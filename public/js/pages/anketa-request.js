// Страница anketa-request.html: предложить правку персонажа (все поля обычной анкеты) или анкеты версии.
// ?char=…&v=… — новая заявка; ?req=… — изменить свою заявку, пока её не проверили (вторая не создаётся)
import { userReady } from "../core/header.js";
import { db, tgPush } from "../core/firebase.js";
import { pushNotice, adminUids, withdrawRequest } from "../core/notify.js";
import { collection, doc, getDoc, getDocs, query, where, runTransaction, writeBatch, serverTimestamp } from "../core/sdk/firestore.js";
import { $, el, fmt } from "../lib/dom.js";
import { BASE_FIELDS, buildFields, readFields } from "../lib/character-fields.js";
import { createAnketaEditor } from "../lib/editor.js";
import { loadFonts } from "../lib/fonts.js";
import { cleanHtml } from "../lib/sanitize.js";
import { parseVer, getVersion, dataOf, applyEditorTheme } from "../versions/engine.js";
import { startDraft } from "../lib/draft.js";

const setStatus = (text) => { $("uploadStatus").textContent = text; };
loadFonts();

const params = new URLSearchParams(location.search);
const reqId = params.get("req");     // правим уже поданную заявку
const me = await userReady;

let old = null;                      // поданная заявка
if (reqId && me.user) {
  try {
    const s = await getDoc(doc(db, "requests", reqId));
    if (s.exists()) old = s.data();
  } catch (e) { /* чужая или уже удалена */ }
}
const charId = old ? old.charId : params.get("char");
$("cancel").href = reqId ? "inbox.html" : "god.html?id=" + charId;

let ch = null;
try {
  if (charId) {
    const s = await getDoc(doc(db, "characters", charId));
    if (s.exists()) ch = s.data();
  }
} catch (e) { /* нет доступа */ }

const isOwner = !!ch && !!me.isMember && (ch.ownerUids || []).includes(me.user.uid);
const GONE = "Заявка не найдена: она отозвана или удалена.";
const DONE = "Эту заявку уже проверили, изменить её нельзя. Если нужно, предложи новую правку.";

// Почему эту заявку нельзя менять ("" — можно). То же самое проверяют правила базы
function whyNot() {
  if (!old) return GONE;
  if (old.authorUid !== me.user.uid) return "Изменить заявку может только её автор.";
  if (old.type !== "anketa") return "Здесь меняются только заявки на правку персонажа.";
  if (old.status !== "pending") return DONE;
  if (old.version && old.version !== "normal" && !getVersion(old.version)) return "Этой версии персонажа больше нет на сайте.";
  return "";
}
const norm = (s) => String(s || "").replace(/\r\n?/g, "\n").trim();

if (reqId && whyNot()) {
  $("denied").textContent = whyNot();
  $("denied").classList.remove("hidden");
} else if (!isOwner && !(old && me.isAdmin && ch)) {   // админ подаёт заявки и на чужих персонажей
  $("denied").textContent = me.isAdmin
    ? "Ты админ: правь персонажа напрямую кнопкой «Редактировать» на странице персонажа."
    : "Предлагать правки может только владелец персонажа.";
  $("denied").classList.remove("hidden");
} else {
  $("editor").classList.remove("hidden");

  const reqVersion = parseVer(old ? old.version : params.get("v")) || "normal";   // "normal" — обычная анкета
  const isNormal = reqVersion === "normal";
  if (!isNormal) applyEditorTheme(reqVersion);
  $("heading").textContent = (old ? "Изменить заявку" : isNormal ? "Правка персонажа" : "Правка анкеты") + " · " + ch.name;

  // Короткие поля правятся только у обычной анкеты (у версий предлагается правка анкеты).
  // У старых заявок полей может не быть — тогда их и не показываем
  const withFields = isNormal && (!old || !!old.newFields);
  // base… — «как было» на момент подачи; при изменении заявки оно не меняется
  const baseFields = {};
  for (const [k] of BASE_FIELDS) baseFields[k] = norm((old ? old.baseFields || {} : ch)[k]);
  if (withFields) buildFields({ fields: BASE_FIELDS, target: $("fields"), prefix: "f-", source: old ? old.newFields : ch, setStatus });

  const quill = createAnketaEditor("#quill", setStatus);
  const baseHtml = cleanHtml((old ? old.baseHtml : isNormal ? ch.anketa : (dataOf(ch, reqVersion) || {}).anketa) || "");
  quill.clipboard.dangerouslyPasteHTML(old ? cleanHtml(old.newHtml || "") : baseHtml);

  if (old) {
    $("intro").textContent = "Заявка ещё на рассмотрении. Поправь текст и сохрани: админ увидит уже новый вариант, вторая заявка не появится.";
    $("comment").value = old.comment || "";
    $("sendBtn").textContent = "Сохранить изменения";
    const w = el("button", "ghost", "Отозвать заявку");
    w.onclick = async () => {
      if (!(await withdrawRequest(db, reqId))) return;
      draft.clear();
      location.href = "inbox.html";
    };
    $("cancel").before(w);
  } else {
    showPending();
  }

  // Уже есть своя заявка на эту же анкету, и её ещё не проверили: предложим изменить её, а не подавать вторую
  async function showPending() {
    try {
      const s = await getDocs(query(collection(db, "requests"),
        where("authorUid", "==", me.user.uid), where("charId", "==", charId), where("status", "==", "pending")));
      for (const d of s.docs) {
        const r = d.data();
        if (r.type !== "anketa" || (r.version || "normal") !== reqVersion) continue;
        const note = el("div", "note", "Твоя заявка от " + fmt(r.createdAt) + " ещё на рассмотрении. ");
        const bar = el("div", "toolbar");
        const ed = el("a", "btn-link", "Изменить её");
        ed.href = "edit/anketa-request.html?req=" + d.id;
        const w = el("button", "ghost", "Отозвать");
        w.onclick = async () => { if (await withdrawRequest(db, d.id)) note.remove(); };
        bar.append(ed, w);
        note.append(bar);
        $("intro").after(note);
      }
    } catch (e) { console.warn("Поданные заявки:", e); }
  }

  const draft = startDraft({
    key: old ? "reqedit:" + reqId : "req:" + charId + ":" + reqVersion, uid: me.user.uid, quill, after: $("heading"),
    ids: [...(withFields ? BASE_FIELDS.map(([k]) => "f-" + k) : []), "comment"]
  });

  $("sendBtn").onclick = async () => {
    $("error").textContent = "";
    const empty = quill.getText().trim() === "" && !quill.root.querySelector("img");
    if (empty) { $("error").textContent = "Анкета пустая."; return; }

    let newFields = null;
    if (withFields) {
      const raw = readFields(BASE_FIELDS, "f-");
      if (!raw.name) { $("error").textContent = "Нужно хотя бы имя."; return; }
      newFields = {};
      for (const [k] of BASE_FIELDS) newFields[k] = norm(raw[k]);
    }
    const fieldsChanged = withFields && BASE_FIELDS.some(([k]) => newFields[k] !== baseFields[k]);

    const newHtml = cleanHtml(quill.root.innerHTML);
    if (newHtml === baseHtml && !fieldsChanged) {
      $("error").textContent = old
        ? "Текст совпадает с тем, что был до заявки. Если правка больше не нужна, отзови заявку."
        : "Ты ничего не поменял(а).";
      return;
    }
    if (newHtml.length > 150000) { $("error").textContent = "Анкета слишком большая."; return; }

    $("sendBtn").disabled = true;
    if (old) {
      try {
        const ref = doc(db, "requests", reqId);
        // Транзакция: если заявку в этот момент проверили или отозвали, ничего не запишется
        await runTransaction(db, async (tx) => {
          const s = await tx.get(ref);
          if (!s.exists()) throw new Error(GONE);
          if (s.data().status !== "pending") throw new Error(DONE);
          tx.update(ref, {
            newHtml,
            ...(withFields ? { newFields } : {}),
            comment: $("comment").value.trim(),
            editedAt: serverTimestamp()
          });
        });
        draft.clear();
        location.href = "inbox.html";
      } catch (e) {
        $("error").textContent = "Не удалось сохранить: " +
          (e.code === "permission-denied" ? "заявку уже проверили или отозвали." : e.message);
        $("sendBtn").disabled = false;
      }
      return;
    }
    try {
      const reqRef = doc(collection(db, "requests"));
      const req = { id: reqRef.id, charId, charName: ch.name, authorNick: me.nick };

      const batch = writeBatch(db);
      batch.set(reqRef, {
        type: "anketa",
        version: reqVersion,
        charId,
        charName: ch.name,
        authorUid: me.user.uid,
        authorNick: me.nick,
        baseHtml,
        newHtml,
        ...(isNormal ? { baseFields, newFields } : {}),
        comment: $("comment").value.trim(),
        status: "pending",
        createdAt: serverTimestamp()
      });
      // себе: «подана заявка», всем админам: «новая заявка»
      pushNotice(batch, db, me.user.uid, "request_sent", req, me);
      for (const aid of await adminUids(db)) {
        pushNotice(batch, db, aid, "request_new", req, me);
      }
      await batch.commit();
      await tgPush("request", reqRef.id);
      draft.clear();
      location.href = "inbox.html";
    } catch (e) {
      $("error").textContent = "Не удалось отправить: " + e.message;
      $("sendBtn").disabled = false;
    }
  };
}