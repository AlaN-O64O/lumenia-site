// Страница anketa-request.html: предложить правку персонажа (все поля обычной анкеты) или анкеты версии
import { userReady } from "../core/header.js";
import { db, tgPush } from "../core/firebase.js";
import { pushNotice, adminUids } from "../core/notify.js";
import { collection, doc, getDoc, writeBatch, serverTimestamp } from "../core/sdk/firestore.js";
import { $ } from "../lib/dom.js";
import { BASE_FIELDS, buildFields, readFields } from "../lib/character-fields.js";
import { createAnketaEditor } from "../lib/editor.js";
import { loadFonts } from "../lib/fonts.js";
import { cleanHtml } from "../lib/sanitize.js";
import { parseVer, dataOf, applyEditorTheme } from "../versions/engine.js";
import { startDraft } from "../lib/draft.js";

const setStatus = (text) => { $("uploadStatus").textContent = text; };
loadFonts();

const params = new URLSearchParams(location.search);
const charId = params.get("char");
$("cancel").href = "god.html?id=" + charId;

const me = await userReady;

let ch = null;
try {
  if (charId) {
    const s = await getDoc(doc(db, "characters", charId));
    if (s.exists()) ch = s.data();
  }
} catch (e) { /* нет доступа */ }

const isOwner = !!ch && !!me.isMember && (ch.ownerUids || []).includes(me.user.uid);
const norm = (s) => String(s || "").replace(/\r\n?/g, "\n").trim();

if (!isOwner) {
  $("denied").textContent = me.isAdmin
    ? "Ты админ: правь персонажа напрямую кнопкой «Редактировать» на странице персонажа."
    : "Предлагать правки может только владелец персонажа.";
  $("denied").classList.remove("hidden");
} else {
  $("editor").classList.remove("hidden");

  const reqVersion = parseVer(params.get("v")) || "normal";   // "normal" — обычная анкета
  const isNormal = reqVersion === "normal";
  if (!isNormal) applyEditorTheme(reqVersion);
  $("heading").textContent = (isNormal ? "Правка персонажа" : "Правка анкеты") + " · " + ch.name;

  // Короткие поля правятся только у обычной анкеты (у версий предлагается правка анкеты)
  const baseFields = {};
  for (const [k] of BASE_FIELDS) baseFields[k] = norm(ch[k]);
  if (isNormal) buildFields({ fields: BASE_FIELDS, target: $("fields"), prefix: "f-", source: ch, setStatus });

  const quill = createAnketaEditor("#quill", setStatus);
  const baseHtml = cleanHtml((isNormal ? ch.anketa : (dataOf(ch, reqVersion) || {}).anketa) || "");
  quill.clipboard.dangerouslyPasteHTML(baseHtml);

  const draft = startDraft({
    key: "req:" + charId + ":" + reqVersion, uid: me.user.uid, quill, after: $("heading"),
    ids: [...(isNormal ? BASE_FIELDS.map(([k]) => "f-" + k) : []), "comment"]
  });

  $("sendBtn").onclick = async () => {
    $("error").textContent = "";
    const empty = quill.getText().trim() === "" && !quill.root.querySelector("img");
    if (empty) { $("error").textContent = "Анкета пустая."; return; }

    let newFields = null;
    if (isNormal) {
      const raw = readFields(BASE_FIELDS, "f-");
      if (!raw.name) { $("error").textContent = "Нужно хотя бы имя."; return; }
      newFields = {};
      for (const [k] of BASE_FIELDS) newFields[k] = norm(raw[k]);
    }
    const fieldsChanged = isNormal && BASE_FIELDS.some(([k]) => newFields[k] !== baseFields[k]);

    const newHtml = cleanHtml(quill.root.innerHTML);
    if (newHtml === baseHtml && !fieldsChanged) { $("error").textContent = "Ты ничего не поменял(а)."; return; }
    if (newHtml.length > 150000) { $("error").textContent = "Анкета слишком большая."; return; }

    $("sendBtn").disabled = true;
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