// Страница inbox.html
import { userReady } from "../core/header.js";
import { db } from "../core/firebase.js";
import { requestView, relationView, noticeText, pushNotice, withdrawRequest } from "../core/notify.js";
import { collection, doc, getDoc, getDocs, updateDoc, writeBatch, query, orderBy, limit, serverTimestamp } from "../core/sdk/firestore.js";
import { $, el, fmt } from "../lib/dom.js";
import { loadFonts } from "../lib/fonts.js";
import { cleanHtml } from "../lib/sanitize.js";

loadFonts();
const me = await userReady;

function closeModal() { $("modal").classList.add("hidden"); }
$("mClose").onclick = closeModal;
$("modal").onclick = (e) => { if (e.target === $("modal")) closeModal(); };
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

if (!me.user) {
  $("msg").textContent = "Войди в аккаунт, чтобы открыть входящие.";
  $("msg").classList.remove("hidden");
} else {
  const col = collection(db, "users", me.user.uid, "inbox");
  let items = [];

  function updateDot() {
    // кружок на колокольчике обновляет шапка сама
    $("readAll").classList.toggle("hidden", !items.some((x) => !x.read));
  }

  function renderList() {
    const list = $("list");
    list.innerHTML = "";
    if (items.length === 0) {
      const e = el("div", "empty-state");
      e.append(el("span", "big-icon", "🔔"), "Пока нет сообщений.");
      list.append(e);
      return;
    }
    for (const n of items) {
      const t = noticeText(n);
      const card = el("div", "msg" + (n.read ? "" : " unread"));
      const body = el("div", "msg-body");
      body.append(el("div", "msg-title", t.title), el("div", "msg-sub", t.sub), el("div", "msg-meta", fmt(n.createdAt)));
      card.append(el("div", "msg-icon", t.icon), body);
      if (!n.read) card.append(el("span", "msg-dot"));
      card.onclick = () => openNotice(n);
      list.append(card);
    }
  }

  // Ответ владельца на заявку об отношениях (внутри окошка)
  function relationReview(n, rel, body) {
    const box = el("div", "form-field");
    box.append(el("label", "", "Комментарий (обязателен, если возвращаешь)"));
    const ta = el("textarea");
    ta.maxLength = 500;
    box.append(ta);
    body.append(box);

    const bar = el("div", "toolbar");
    const ok = el("button", "", "Принять");
    const no = el("button", "ghost", "Вернуть с комментарием");
    bar.append(ok, no);
    body.append(bar);
    const err = el("div");
    err.id = "error";
    body.append(err);

    const resolve = async (approve) => {
      const text = ta.value.trim();
      if (!approve && !text) {
        err.textContent = "Напиши комментарий, почему возвращаешь.";
        return;
      }
      ok.disabled = true;
      no.disabled = true;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, "characters", n.charId, "relations", n.reqId), {
          status: approve ? "approved" : "rejected",
          reviewComment: text,
          reviewedBy: me.nick,
          reviewedAt: serverTimestamp()
        });
        const req = {
          id: n.reqId, charId: n.charId, charName: n.charName,
          authorNick: rel.author, toId: rel.toId, toName: rel.toName
        };
        pushNotice(batch, db, rel.authorUid, approve ? "relation_approved" : "relation_rejected", req, me);
        await batch.commit();
        closeModal();
      } catch (e) {
        err.textContent = "Не удалось: " + e.message;
        ok.disabled = false;
        no.disabled = false;
      }
    };
    ok.onclick = () => resolve(true);
    no.onclick = () => resolve(false);
  }

  async function openNotice(n) {
    // отмечаем прочитанным
    if (!n.read) {
      n.read = true;
      renderList();
      updateDot();
      try { await updateDoc(doc(db, "users", me.user.uid, "inbox", n.id), { read: true }); } catch (e) {}
    }

    const t = noticeText(n);
    const body = $("mBody");
    body.innerHTML = "";
    body.append(el("h2", "", t.title), el("div", "m-meta", t.sub + " · " + fmt(n.createdAt)));

    // Новость от админов: показываем полный текст
    if (n.type === "news") {
      let news = null;
      try {
        const s = await getDoc(doc(db, "news", n.newsId));
        if (s.exists()) news = s.data();
      } catch (e) { /* нет доступа */ }
      if (!news) {
        body.append(el("p", "muted", "Эта новость удалена."));
      } else {
        if (news.image && news.image.startsWith("https://")) {
          const img = el("img", "news-cover");
          img.src = news.image; img.alt = "";
          body.append(img);
        }
        const wrap = el("div", "ql-snow");
        const text = el("div", "ql-editor view-only");
        text.innerHTML = cleanHtml(news.html);
        wrap.append(text);
        body.append(wrap);
        if (news.updatedAt) body.append(el("div", "m-meta", "Изменено " + fmt(news.updatedAt)));
      }
      $("modal").classList.remove("hidden");
      return;
    }

    // Комментарий под персонажем: текст (если ещё не удалён) и ссылка на страницу
    if (n.type.startsWith("comment_")) {
      let cm = null;
      try {
        const s = await getDoc(doc(db, "characters", n.charId, "comments", n.reqId));
        if (s.exists()) cm = s.data();
      } catch (e) { /* нет доступа */ }
      if (!cm) {
        body.append(el("p", "muted", "Комментарий уже удалён."));
      } else {
        const text = el("div", "m-text", cm.text);
        text.style.whiteSpace = "pre-wrap";
        body.append(text);
      }
      const go = el("a", "btn-link", "Открыть персонажа");
      go.href = "god.html?id=" + n.charId + "#comments";
      body.append(go);
      $("modal").classList.remove("hidden");
      return;
    }

    const isRel = n.type.startsWith("relation_");
    let r = null;
    try {
      const ref = isRel
        ? doc(db, "characters", n.charId, "relations", n.reqId)
        : doc(db, "requests", n.reqId);
      const s = await getDoc(ref);
      if (s.exists()) r = s.data();
    } catch (e) { /* нет доступа */ }

    if (!r) {
      body.append(el("p", "muted", isRel
        ? "Отношения отозваны или удалены."
        : "Заявка отозвана или удалена."));
    } else if (isRel) {
      body.append(relationView(r, { charId: n.charId, charName: n.charName }));
      // владельцу адресата: ответить прямо здесь
      if (n.type === "relation_new" && r.status === "pending") relationReview(n, r, body);
    } else {
      body.append(requestView(r));
      const bar = el("div", "toolbar");

      // админу: перейти к проверке
      if (me.isAdmin && (n.type === "request_new" || n.type.startsWith("admin_"))) {
        const go = el("a", "btn-link", r.status === "pending" ? "Проверить" : "Открыть в админ-панели");
        go.href = "admin.html?tab=requests&req=" + n.reqId;
        bar.append(go);
      }
      // автору: изменить (только правку персонажа) или отозвать, пока не проверили
      if (n.type === "request_sent" && r.status === "pending" && r.authorUid === me.user.uid) {
        if (r.type === "anketa") {
          const ed = el("a", "btn-link", "Изменить заявку");
          ed.href = "edit/anketa-request.html?req=" + n.reqId;
          bar.append(ed);
        }
        const w = el("button", "ghost", "Отозвать заявку");
        w.onclick = async () => { if (await withdrawRequest(db, n.reqId)) closeModal(); };
        bar.append(w);
      }
      body.append(bar);
    }
    $("modal").classList.remove("hidden");
  }

  $("readAll").onclick = async () => {
    const unread = items.filter((x) => !x.read);
    if (!unread.length) return;
    const batch = writeBatch(db);
    unread.forEach((x) => batch.update(doc(db, "users", me.user.uid, "inbox", x.id), { read: true }));
    try {
      await batch.commit();
      unread.forEach((x) => (x.read = true));
      renderList();
      updateDot();
    } catch (e) {
      $("msg").textContent = "Не удалось: " + e.message;
      $("msg").classList.remove("hidden");
    }
  };

  try {
    const snap = await getDocs(query(col, orderBy("createdAt", "desc"), limit(50)));
    items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderList();
    updateDot();
  } catch (e) {
    $("msg").textContent = "Не удалось загрузить: " + e.message;
    $("msg").classList.remove("hidden");
  }
}
  
