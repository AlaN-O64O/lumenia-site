// Страница admin.html
import { userReady, ROLE_LABEL } from "../core/header.js";
import { db, auth, firebaseConfig, adminAction } from "../core/firebase.js";
import { requestView, pushNotice, adminUids } from "../core/notify.js";
import { initializeApp, getApps } from "../core/sdk/app.js";
import { getAuth, createUserWithEmailAndPassword, signOut } from "../core/sdk/auth.js";
import { collection, doc, getDoc, getDocs, query, where, orderBy, limit, writeBatch, runTransaction, serverTimestamp, deleteDoc, deleteField } from "../core/sdk/firestore.js";
import { $, el, fmt, addRoleBadge, fillAvatar } from "../lib/dom.js";
import { loadFonts } from "../lib/fonts.js";
import { cleanHtml } from "../lib/sanitize.js";
import { dataOf, getVersion, anketaKey } from "../versions/engine.js";

loadFonts();
const me = await userReady;
const params = new URLSearchParams(location.search);

if (!me.isAdmin) {
  $("denied").classList.remove("hidden");
} else {
  $("panel").classList.remove("hidden");

  // ---------- Вкладки ----------
  const tabs = [...document.querySelectorAll(".atab")];
  function showTab(name) {
    tabs.forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    $("tab-requests").classList.toggle("hidden", name !== "requests");
    $("tab-accounts").classList.toggle("hidden", name !== "accounts");
    $("tab-news").classList.toggle("hidden", name !== "news");
  }
  tabs.forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
  showTab(["accounts", "news"].includes(params.get("tab")) ? params.get("tab") : "requests");

  // ---------- Окно проверки ----------
  function closeModal() { $("modal").classList.add("hidden"); }
  $("mClose").onclick = closeModal;
  $("modal").onclick = (e) => { if (e.target === $("modal")) closeModal(); };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  // Метка текста заявки: когда подана и когда изменена. Другая метка — автор уже поменял текст
  const stamp = (r) => [r.createdAt, r.editedAt].map((t) => (t ? t.seconds + "." + t.nanoseconds : "")).join("|");

  async function resolve(id, r, approve, text, btns, errBox) {
    const isNewChar = r.type === "newchar";
    // заявка на версию, которой больше нет в реестре: не пишем её в обычную анкету
    if (!isNewChar && approve && r.version && r.version !== "normal" && !getVersion(r.version)) {
      errBox.textContent = "Версия «" + r.version + "» убрана из реестра (js/config/character-features.js), принять нельзя.";
      return;
    }
    if (!approve && !text) {
      errBox.textContent = "Напиши комментарий, почему возвращаешь.";
      return;
    }
    btns.forEach((b) => (b.disabled = true));
    let stale = false;   // заявку изменили, отозвали или проверили, пока она была открыта
    try {
      const admins = await adminUids(db);
      const newRef = doc(collection(db, "characters"));
      // Транзакция: перечитывает заявку и пишет, только если она всё та же, что на экране у админа.
      // Если автор меняет её в этот самый миг, база повторит проверку заново
      await runTransaction(db, async (tx) => {
        const reqRef = doc(db, "requests", id);
        const now = await tx.get(reqRef);
        stale = !now.exists() || now.data().status !== "pending" || stamp(now.data()) !== stamp(r);
        if (stale) throw new Error("заявка изменилась.");
        let newCharId = "";
        if (approve) {
          if (isNewChar) {
            // создаём персонажа из заявки; владельцы — как указал автор
            const d = r.data || {};
            newCharId = newRef.id;
            tx.set(newRef, {
              name: d.name || "", title: d.title || "", quote: d.quote || "",
              avatar: d.avatar || "", arts: d.arts || "", anketa: d.anketa || "",
              ownerUids: d.ownerUids || [r.authorUid], archived: false, createdAt: serverTimestamp()
            });
          } else {
            tx.update(doc(db, "characters", r.charId),
              getVersion(r.version)
                ? { [anketaKey(r.version)]: r.newHtml, updatedAt: serverTimestamp() }
                : { ...(r.newFields || {}), anketa: r.newHtml, updatedAt: serverTimestamp() });
          }
        }
        tx.update(reqRef, {
          status: approve ? "approved" : "rejected",
          adminComment: text,
          resolvedAt: serverTimestamp(),
          resolvedBy: me.nick,
          ...(newCharId ? { createdCharId: newCharId } : {})
        });
        const req = {
          id, charId: newCharId || r.charId || "", charName: r.charName, authorNick: r.authorNick,
          ...(isNewChar ? { kind: "newchar" } : {})
        };
        // автору: принято или нет
        pushNotice(tx, db, r.authorUid, approve ? "request_approved" : "request_rejected", req, me);
        // всем админам: что заявку проверили
        for (const aid of admins) {
          pushNotice(tx, db, aid, approve ? "admin_approved" : "admin_rejected", req, me);
        }
      });
      closeModal();
      await loadRequests();
    } catch (e) {
      if (stale) {                       // ничего не записано: показываем заявку заново, комментарий админа сохраняем
        await openReview(id, null, { changed: true, text });
        await loadRequests();
        return;
      }
      errBox.textContent = "Не удалось: " + e.message;
      btns.forEach((b) => (b.disabled = false));
    }
  }

  // Ждущую заявку всегда перечитываем: автор мог изменить или отозвать её, пока открыта админка.
  // changed — заявка поменялась, пока админ её проверял; text — комментарий, который он уже набрал
  async function openReview(id, r, { changed = false, text = "" } = {}) {
    if (!r || r.status === "pending") {
      try {
        const s = await getDoc(doc(db, "requests", id));
        r = s.exists() ? s.data() : null;
      } catch (e) { alert("Не удалось открыть заявку: " + e.message); return; }
    }
    if (!r) {
      $("mBody").replaceChildren(el("h2", "", "Заявки больше нет"),
        el("p", "muted", "Заявка отозвана или удалена."));
      $("modal").classList.remove("hidden");
      return;
    }

    const body = el("div");
    if (changed) {
      body.append(el("div", "note", r.status === "pending"
        ? "Пока заявка была открыта, автор её изменил. Ничего не принято и не возвращено. Ниже новый текст: проверь его ещё раз."
        : "Эту заявку уже проверили, пока она была у тебя открыта. Твоё решение не записано."));
    }
    body.append(el("h2", "", r.type === "newchar"
      ? "Новый персонаж: «" + (r.charName || "?") + "»"
      : "Заявка на правку: «" + (r.charName || "?") + "»" + (getVersion(r.version) ? getVersion(r.version).texts.requestTitle : "")));

    // Анкета от гостевого аккаунта: покажем его Telegram, чтобы было кому написать
    if (r.type === "newchar" && r.authorUid) {
      try {
        const us = await getDoc(doc(db, "users", r.authorUid));
        if (us.exists() && us.data().role === "guest") {
          const note = el("div", "note", "Гостевой аккаунт «" + (us.data().nick || "?") + "». ");
          const tg = us.data().telegram || "";
          if (tg) {
            const a = el("a", "", "Написать в Telegram: @" + tg);
            a.href = "https://t.me/" + encodeURIComponent(tg);
            a.target = "_blank"; a.rel = "noopener";
            note.append(a);
          }
          note.append(el("div", "muted",
            "Принятие анкеты не меняет роль: игроком гостя делает кнопка «Принять как игрока» во вкладке «Аккаунты»."));
          body.append(note);
        }
      } catch (e) { /* не страшно */ }
    }

    if (r.status === "pending" && r.type !== "newchar") {
      // предупреждение, если анкету меняли после подачи заявки
      try {
        const cs = await getDoc(doc(db, "characters", r.charId));
        if (cs.exists()) {
          const cur = cs.data();
          const curHtml = cleanHtml((getVersion(r.version) ? (dataOf(cur, r.version) || {}).anketa : cur.anketa) || "");
          const norm = (s) => String(s || "").replace(/\r\n?/g, "\n").trim();
          const htmlMoved = curHtml !== cleanHtml(r.baseHtml || "");
          const fieldsMoved = !!r.baseFields && Object.keys(r.baseFields).some((k) => norm(cur[k]) !== norm(r.baseFields[k]));
          if (htmlMoved || fieldsMoved) {
            body.append(el("div", "note",
              "Внимание: после подачи заявки персонажа уже меняли. " +
              "Если принять, текущие данные на сайте будут заменены тем, что справа."));
          }
        }
      } catch (e) { /* не страшно */ }
    }

    body.append(requestView(r));

    if (r.status === "pending") {
      const box = el("div", "form-field");
      box.append(el("label", "", "Комментарий (обязателен, если возвращаешь)"));
      const ta = el("textarea");
      ta.maxLength = 500;
      ta.value = text;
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

      ok.onclick = () => resolve(id, r, true, ta.value.trim(), [ok, no], err);
      no.onclick = () => resolve(id, r, false, ta.value.trim(), [ok, no], err);
    }
    $("mBody").replaceChildren(body);
    $("modal").classList.remove("hidden");
  }

  // ---------- Списки заявок ----------
  const ICON = { pending: "📝", approved: "✅", rejected: "↩️" };
  function reqCard(x, dim) {
    const card = el("div", "msg" + (dim ? " dim" : " unread"));
    const body = el("div", "msg-body");
    const sub = "Подал(а): " + (x.authorNick || "?") +
      (x.status === "approved" ? " · принял(а) " + (x.resolvedBy || "") : "") +
      (x.status === "rejected" ? " · вернул(а) " + (x.resolvedBy || "") : "");
    body.append(
      el("div", "msg-title", "«" + (x.charName || "?") + "» · " + (x.type === "newchar" ? "новый персонаж" : x.newFields ? "правка персонажа" : "правка анкеты")),
      el("div", "msg-sub", sub),
      el("div", "msg-meta", fmt(x.createdAt) + (x.editedAt ? " · изменена " + fmt(x.editedAt) : ""))
    );
    card.append(el("div", "msg-icon", ICON[x.status] || "📝"), body);
    card.onclick = () => openReview(x.id, x);
    return card;
  }
  function fillList(listEl, arr, dim, emptyText) {
    listEl.innerHTML = "";
    if (arr.length === 0) { listEl.append(el("div", "muted", emptyText)); return; }
    arr.forEach((x) => listEl.append(reqCard(x, dim)));
  }

  async function loadRequests() {
    const col = collection(db, "requests");
    const toItem = (d) => ({ id: d.id, ...d.data() });
    const [p, h] = await Promise.all([
      getDocs(query(col, where("status", "==", "pending"))),
      getDocs(query(col, orderBy("createdAt", "desc"), limit(30)))
    ]);
    const time = (x) => (x.createdAt ? x.createdAt.toMillis() : 0);
    const pending = p.docs.map(toItem).sort((a, b) => time(b) - time(a));
    const history = h.docs.map(toItem).filter((x) => x.status !== "pending");

    $("pendTitle").textContent = "На проверке (" + pending.length + ")";
    $("reqCount").textContent = pending.length;
    $("reqCount").classList.toggle("hidden", pending.length === 0);
    fillList($("pendList"), pending, false, "Новых заявок нет.");
    fillList($("histList"), history, true, "Пока ничего не обработано.");
  }

  // ---------- Новости: список с правкой и удалением ----------
  async function loadNewsAdmin() {
    const box = $("newsAdminList");
    box.innerHTML = "";
    try {
      const snap = await getDocs(query(collection(db, "news"), orderBy("createdAt", "desc"), limit(50)));
      if (snap.empty) { box.append(el("div", "muted", "Новостей пока нет.")); return; }
      for (const d of snap.docs) {
        const n = d.data();
        const card = el("div", "msg");
        const body = el("div", "msg-body");
        body.append(
          el("div", "msg-title", n.title || "Без заголовка"),
          el("div", "msg-sub", (n.author || "?") + (n.tg ? " · ✈️ в Telegram" : "") + (n.updatedAt ? " · изменено" : "")),
          el("div", "msg-meta", fmt(n.createdAt))
        );
        const edit = el("a", "muted", "Править");
        edit.href = "edit/news-edit.html?id=" + d.id;
        const del = el("a", "muted", "Удалить");
        del.onclick = async () => {
          if (!confirm("Удалить новость «" + (n.title || "") + "»? Во входящих у участников останется заголовок, а текст откроется как «удалена». В Telegram отправленное сообщение останется.")) return;
          try { await deleteDoc(doc(db, "news", d.id)); await loadNewsAdmin(); }
          catch (e) { alert("Не удалось удалить: " + e.message); }
        };
        const act = el("div", "t-actions");
        act.append(edit, del);
        body.append(act);
        card.append(el("div", "msg-icon", "📣"), body);
        box.append(card);
      }
    } catch (e) {
      box.append(el("div", "muted", "Не удалось загрузить новости: " + e.message));
    }
  }

  // ---------- Обновление схемы (один раз) ----------
  $("migrateBtn").onclick = async () => {
    if (!confirm("Выполнить обновление схемы?")) return;
    $("migrateMsg").textContent = "Работаю…";
    try {
      const us = await getDocs(collection(db, "users"));
      const byNick = {};
      const batch = writeBatch(db);
      us.docs.forEach((d) => {
        const u = d.data();
        byNick[(u.nick || "").toLowerCase()] = d.id;
        batch.set(doc(db, "profiles", d.id), { nick: u.nick || "", avatar: u.avatar || "", role: u.role || "player" });
      });
      const cs = await getDocs(collection(db, "characters"));
      let fixed = 0;
      cs.docs.forEach((c) => {
        const d = c.data();
        if (Array.isArray(d.ownerUids)) return;   // уже перенесено
        const uids = (d.owners || [])
          .map((n) => byNick[(n || "").toLowerCase()])
          .filter(Boolean);
        batch.update(c.ref, { ownerUids: uids });
        fixed++;
      });
      await batch.commit();
      $("migrateMsg").textContent =
        "Готово ✓ Участников: " + us.size + ", персонажей обновлено: " + fixed;
    } catch (e) {
      $("migrateMsg").textContent = "Не удалось: " + e.message;
    }
  };

  // ---------- Переименование участника админом ----------
  async function renameUser(u) {
    const input = prompt("Новое имя на сайте для «" + u.nick + "»:", u.nick);
    if (input === null) return;
    const nick = input.trim();
    if (!nick || nick === u.nick) return;

    const all = await getDocs(collection(db, "users"));
    if (all.docs.some((d) => d.id !== u.id && (d.data().nick || "").toLowerCase() === nick.toLowerCase())) {
      alert("Имя «" + nick + "» уже занято.");
      return;
    }
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "users", u.id), { nick });
      batch.update(doc(db, "profiles", u.id), { nick });
      await batch.commit();
      await loadUsers();
    } catch (e) {
      alert("Не удалось переименовать: " + e.message);
    }
  }

  // Удаление аккаунта целиком делает воркер (у сайта нет прав удалять чужие аккаунты входа).
  // Персонажи, где он единственный владелец, уходят в архив.
  async function deleteUser(u, btn) {
    const name = u.nick || "?";
    if (u.role === "guest") {
      if (!confirm("Удалить гостевой аккаунт «" + name + "»?")) return;
    } else {
      const typed = prompt("Удалить аккаунт игрока «" + name + "» навсегда?\n" +
        "Его персонажи (где он единственный владелец) уйдут в архив.\n\nДля подтверждения впиши ник:");
      if (typed === null) return;
      if (typed.trim() !== name) { alert("Ник не совпал — ничего не удалено."); return; }
    }
    btn.disabled = true;
    btn.textContent = "Удаляю…";
    try {
      const answer = await adminAction("deleteUser", u.id);
      if (answer !== "ok") throw new Error(answer);
      await loadUsers();
    } catch (e) {
      alert("Не удалось удалить: " + e.message);
      btn.disabled = false;
      btn.textContent = "Удалить";
    }
  }

  $("cleanupBtn").onclick = async () => {
    const msg = $("cleanupMsg");
    $("cleanupBtn").disabled = true;
    msg.textContent = "Проверяю…";
    try {
      const answer = await adminAction("cleanupGuests");
      if (!answer.startsWith("ok:")) throw new Error(answer);
      const n = Number(answer.slice(3));
      msg.textContent = n ? "Удалено гостей: " + n : "Удалять некого.";
      if (n) await loadUsers();
    } catch (e) {
      msg.textContent = "Не вышло: " + e.message;
    }
    $("cleanupBtn").disabled = false;
  };

  // Гостевой аккаунт → полноценный игрок: роль player и публичная мини-карточка (profiles).
  // Ник остаётся логином, игрок сам сменит его и поставит аватарку в профиле.
  async function acceptGuest(u) {
    if (!confirm("Сделать «" + (u.nick || "?") + "» полноценным игроком?")) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, "users", u.id), { role: "player" });
      batch.set(doc(db, "profiles", u.id), { nick: u.nick || "", avatar: u.avatar || "", role: "player" });
      await batch.commit();
      await loadUsers();
    } catch (e) {
      alert("Не удалось принять: " + e.message);
    }
  }

  async function syncProfileRoles(users) {
    try {
      const ps = await getDocs(collection(db, "profiles"));
      const have = new Map(ps.docs.map((d) => [d.id, d.data()]));
      const batch = writeBatch(db);
      let n = 0;
      for (const u of users) {
        const p = have.get(u.id);
        const role = u.role || "player";
        if (p && p.role !== role) { batch.update(doc(db, "profiles", u.id), { role }); n++; }
      }
      if (n) await batch.commit();
    } catch (e) {
      console.warn("Не удалось обновить роли в профилях:", e);
    }
  }

  // ---------- Логины: перенос в закрытую коллекцию logins (один раз) ----------
  // Раньше логин лежал в users/{uid}.login, а users читает любой участник. Теперь — в logins/{uid}, их видят только админы.
  $("hideLoginsBtn").onclick = async () => {
    if (!confirm("Перенести логины в закрытое место? Из открытой карточки участника поле login будет убрано.")) return;
    $("hideLoginsMsg").textContent = "Работаю…";
    try {
      const us = await getDocs(collection(db, "users"));
      const todo = us.docs.filter((d) => typeof d.data().login === "string" && d.data().login);
      for (let i = 0; i < todo.length; i += 200) {          // по 2 записи на человека, в пакете не больше 500
        const batch = writeBatch(db);
        for (const d of todo.slice(i, i + 200)) {
          batch.set(doc(db, "logins", d.id), { login: d.data().login });   // сначала копия в закрытое место…
          batch.update(d.ref, { login: deleteField() });                  // …и в том же пакете убираем из открытого
        }
        await batch.commit();
      }
      $("hideLoginsMsg").textContent = todo.length ? "Готово ✓ Перенесено логинов: " + todo.length : "Переносить нечего ✓";
      await loadUsers();
    } catch (e) {
      $("hideLoginsMsg").textContent = "Не удалось: " + e.message;
    }
  };

  // ---------- Аккаунты: список ----------
  async function loadUsers() {
    const snap = await getDocs(collection(db, "users"));
    const users = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    // логины из закрытой коллекции (у старых аккаунтов, пока их не перенесли, логин ещё в самом users)
    const logins = new Map();
    try {
      (await getDocs(collection(db, "logins"))).docs.forEach((d) => logins.set(d.id, d.data().login));
    } catch (e) { console.warn("Логины:", e); }
    users.forEach((u) => { u.login = logins.get(u.id) || u.login || ""; });
    const time = (u) => (u.createdAt ? u.createdAt.toMillis() : 0);
    // Гости — наверху: их нужно принять или удалить
    const rank = (r) => (r === "guest" ? -1 : r === "admin_premium" ? 0 : r === "admin" ? 1 : 2);
    users.sort((a, b) => rank(a.role) - rank(b.role) || time(a) - time(b));

    syncProfileRoles(users);

    $("listTitle").textContent = "Аккаунты (" + users.length + ")";
    const list = $("userList");
    list.innerHTML = "";
    for (const u of users) {
      const row = document.createElement("a");
      row.className = "user-row";
      row.href = "profile.html?id=" + u.id;

      const ava = document.createElement("div");
      ava.className = "hdr-avatar";
      fillAvatar(ava, u.avatar, u.nick);

      addRoleBadge(ava, u.role);

      const main = document.createElement("div");
      main.className = "u-main";
      const nick = document.createElement("div");
      nick.className = "u-nick"; nick.textContent = u.nick || "—";
      const login = document.createElement("div");
      login.className = "u-login"; login.textContent = u.login ? "@" + u.login : "";
      main.append(nick, login);

      const role = document.createElement("div");
      role.className = "u-role";
      role.textContent = ROLE_LABEL[u.role] || "Участник";

      const date = document.createElement("div");
      date.className = "u-date";
      date.textContent = u.createdAt ? u.createdAt.toDate().toLocaleDateString("ru-RU") : "";

      const ren = document.createElement("button");
      ren.className = "ghost small";
      ren.style.marginTop = "0";
      if (u.role === "guest") {
        // У гостя вместо «Переименовать» — принятие; ник он потом поставит сам в профиле
        if (u.telegram) login.textContent += (u.login ? " · " : "") + "ТГ @" + u.telegram;
        row.classList.add("guest-row");
        ren.className = "small";
        ren.textContent = "Принять как игрока";
        ren.onclick = (e) => { e.preventDefault(); e.stopPropagation(); acceptGuest(u); };
      } else {
        ren.textContent = "Переименовать";
        ren.onclick = (e) => { e.preventDefault(); e.stopPropagation(); renameUser(u); };
      }

      row.append(ava, main, role, date, ren);
      // Удалить можно гостя или игрока (админов — нет), себя — нет
      if ((u.role === "guest" || !u.role || u.role === "player") && u.id !== me.user.uid) {
        const del = document.createElement("button");
        del.className = "ghost small danger";
        del.style.marginTop = "0";
        del.textContent = "Удалить";
        del.onclick = (e) => { e.preventDefault(); e.stopPropagation(); deleteUser(u, del); };
        row.append(del);
      }
      list.append(row);
    }
  }

  // ---------- Аккаунты: создание ----------
  $("genPass").onclick = () => {
    const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const arr = crypto.getRandomValues(new Uint32Array(10));
    $("newPass").value = [...arr].map((n) => chars[n % chars.length]).join("");
  };

  $("createBtn").onclick = async () => {
    $("createMsg").textContent = "";
    $("creds").classList.add("hidden");
    $("copyCreds").classList.add("hidden");

    const login = $("newLogin").value.trim().toLowerCase();
    const nick = $("newNick").value.trim();
    const pass = $("newPass").value;
    const role = $("newRole").value;

    if (!/^[a-z0-9._-]{3,20}$/.test(login)) {
      $("createMsg").textContent = "Ник для входа: 3–20 символов, только латиница, цифры, точка, дефис, подчёркивание.";
      return;
    }
    if (!nick) { $("createMsg").textContent = "Укажи имя на сайте."; return; }
    if (pass.length < 6) { $("createMsg").textContent = "Пароль должен быть не короче 6 символов."; return; }

    const existing = await getDocs(collection(db, "users"));
    if (existing.docs.some((d) => (d.data().nick || "").toLowerCase() === nick.toLowerCase())) {
      $("createMsg").textContent = "Имя «" + nick + "» уже занято, возьми другое.";
      return;
    }

    $("createBtn").disabled = true;
    $("createMsg").textContent = "Создаю…";
    try {
      // Запасное подключение: новый аккаунт создаётся в нём, а ты остаёшься в своём
      const secondary = getApps().find((a) => a.name === "secondary")
        || initializeApp(firebaseConfig, "secondary");
      const sAuth = getAuth(secondary);
      const cred = await createUserWithEmailAndPassword(sAuth, login + "@lumenia.local", pass);
      await signOut(sAuth);

      const nb = writeBatch(db);
      nb.set(doc(db, "users", cred.user.uid), {
        nick, role, avatar: "", bio: "", telegram: "", createdAt: serverTimestamp()
      });
      nb.set(doc(db, "logins", cred.user.uid), { login });   // логин — в закрытое место, его видят только админы
      nb.set(doc(db, "profiles", cred.user.uid), { nick, avatar: "", role });
      await nb.commit();

      $("createMsg").textContent = "Готово ✓";
      const text = "Сайт: https://lumenia-gods.web.app\nНик для входа: " + login + "\nПароль: " + pass;
      $("creds").textContent = text;
      $("creds").classList.remove("hidden");
      $("copyCreds").classList.remove("hidden");
      $("copyCreds").onclick = () => navigator.clipboard.writeText(text);

      $("newLogin").value = ""; $("newNick").value = ""; $("newPass").value = "";
      await loadUsers();
    } catch (e) {
      $("createMsg").textContent = e.code === "auth/email-already-in-use"
        ? "Такой ник уже занят. Если его нет в списке ниже, удали аккаунт в консоли Firebase (Authentication) и попробуй снова."
        : "Не удалось создать: " + e.message;
    }
    $("createBtn").disabled = false;
  };

  // ---------- Запуск ----------
  await Promise.all([loadRequests(), loadUsers(), loadNewsAdmin()]);

  // ссылка из уведомления: открыть нужную заявку сразу
  const reqId = params.get("req");
  if (reqId) openReview(reqId, null);
}
  
