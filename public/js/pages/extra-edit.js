// Страница extra-edit.html
import { userReady } from "../core/header.js";
import { db } from "../core/firebase.js";
import { collection, doc, getDoc, addDoc, updateDoc, serverTimestamp } from "../core/sdk/firestore.js";
import { $ } from "../lib/dom.js";
import { createAnketaEditor } from "../lib/editor.js";
import { loadFonts } from "../lib/fonts.js";
import { cleanHtml } from "../lib/sanitize.js";
import { parseVer, entryFlag, entryVer, applyEditorTheme } from "../versions/engine.js";
import { startDraft } from "../lib/draft.js";

const setStatus = (text) => { $("uploadStatus").textContent = text; };
loadFonts();

const params = new URLSearchParams(location.search);
const entryVersion = parseVer(params.get("v"));   // версия, в которую попадёт новая запись (&v=…)
const charId = params.get("char");
const entryId = params.get("id");
$("cancel").href = "god.html?id=" + charId + "&tab=extra";

const me = await userReady;

// Персонаж и (при правке) сама запись
let ch = null, entry = null;
try {
  if (charId) {
    const s = await getDoc(doc(db, "characters", charId));
    if (s.exists()) ch = s.data();
  }
  if (ch && entryId) {
    const s = await getDoc(doc(db, "characters", charId, "extras", entryId));
    if (s.exists()) entry = s.data();
  }
} catch (e) { /* нет доступа */ }

const isAdmin = me.isAdmin;
const isOwner = !!ch && !!me.isMember && (ch.ownerUids || []).includes(me.user.uid);
const allowed = !!ch && !!me.isMember && (isAdmin || isOwner) &&
  (!entryId || (entry && (isAdmin || entry.authorUid === me.user.uid)));

if (!allowed) {
  $("denied").classList.remove("hidden");
} else {
  $("editor").classList.remove("hidden");
  applyEditorTheme(entry ? entryVer(entry) : entryVersion);
  $("heading").textContent = (entryId ? "Правка записи" : "Новая запись") + " · " + ch.name;
  $("title").value = entry ? entry.title || "" : "";
  $("kind").value = entry ? entry.kind || "other" : "fact";

  const quill = createAnketaEditor("#quill", setStatus);
  if (entry) quill.clipboard.dangerouslyPasteHTML(cleanHtml(entry.html));

  const draft = startDraft({
    key: "extra:" + charId + ":" + (entryId || "new:" + (entryVersion || "")), uid: me.user.uid, quill, after: $("heading"),
    ids: ["title", "kind"]
  });

  $("saveBtn").onclick = async () => {
    $("error").textContent = "";
    const empty = quill.getText().trim() === "" && !quill.root.querySelector("img");
    if (empty) { $("error").textContent = "Запись пустая."; return; }

    const html = cleanHtml(quill.root.innerHTML);
    const title = $("title").value.trim();
    const kind = $("kind").value;

    $("saveBtn").disabled = true;
    try {
      if (entryId) {
        await updateDoc(doc(db, "characters", charId, "extras", entryId),
          { html, title, kind, updatedAt: serverTimestamp() });
      } else {
        await addDoc(collection(db, "characters", charId, "extras"), {
          ...entryFlag(entryVersion),
          html, title, kind,
          author: me.nick,
          authorUid: me.user.uid,
          createdAt: serverTimestamp()
        });
      }
      draft.clear();
      location.href = "god.html?id=" + charId + "&tab=extra" + (entryVersion ? "&v=" + entryVersion : "");
    } catch (e) {
      $("error").textContent = "Не удалось сохранить: " + e.message;
      $("saveBtn").disabled = false;
    }
  };
}
  
