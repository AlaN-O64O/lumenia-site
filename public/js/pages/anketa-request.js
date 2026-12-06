// Страница anketa-request.html
import { userReady } from "../core/header.js";
import { db, tgPush } from "../core/firebase.js";
import { pushNotice, adminUids } from "../core/notify.js";
import { collection, doc, getDoc, writeBatch, serverTimestamp } from "../core/sdk/firestore.js";
import { $ } from "../lib/dom.js";
import { createAnketaEditor } from "../lib/editor.js";
import { loadFonts } from "../lib/fonts.js";
import { cleanHtml } from "../lib/sanitize.js";
import { parseVer, dataOf } from "../versions/engine.js";

const setStatus = (text) => { $("uploadStatus").textContent = text; };
loadFonts();

const charId = new URLSearchParams(location.search).get("char");
$("cancel").href = "god.html?id=" + charId;

const me = await userReady;

let ch = null;
try {
  if (charId) {
    const s = await getDoc(doc(db, "characters", charId));
    if (s.exists()) ch = s.data();
  }
} catch (e) { /* нет доступа */ }

const isOwner = !!ch && !!me.user && (ch.ownerUids || []).includes(me.user.uid);

if (!isOwner) {
  $("denied").textContent = me.isAdmin
    ? "Ты админ: правь анкету напрямую кнопкой «Редактировать» на странице персонажа."
    : "Предлагать правки может только владелец персонажа.";
  $("denied").classList.remove("hidden");
} else {
  $("editor").classList.remove("hidden");
  $("heading").textContent = "Правка анкеты · " + ch.name;

  const quill = createAnketaEditor("#quill", setStatus);

  const reqVersion = parseVer(new URLSearchParams(location.search).get("v")) || "normal";   // "normal" — обычная анкета
  const baseHtml = cleanHtml((reqVersion === "normal" ? ch.anketa : (dataOf(ch, reqVersion) || {}).anketa) || "");
  quill.clipboard.dangerouslyPasteHTML(baseHtml);

  $("sendBtn").onclick = async () => {
    $("error").textContent = "";
    const empty = quill.getText().trim() === "" && !quill.root.querySelector("img");
    if (empty) { $("error").textContent = "Анкета пустая."; return; }

    const newHtml = cleanHtml(quill.root.innerHTML);
    if (newHtml === baseHtml) { $("error").textContent = "Ты ничего не поменял(а)."; return; }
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
      location.href = "inbox.html";
    } catch (e) {
      $("error").textContent = "Не удалось отправить: " + e.message;
      $("sendBtn").disabled = false;
    }
  };
}
  
