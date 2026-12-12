// Редактор людского обличия (edit/human-edit.html?id=<персонаж>). Правят админы.
import { userReady } from "../core/header.js";
import { db } from "../core/firebase.js";
import { doc, getDoc, updateDoc, serverTimestamp, deleteField } from "../core/sdk/firestore.js";
import { $ } from "../lib/dom.js";
import { loadFonts } from "../lib/fonts.js";
import { buildFields, readFields } from "../lib/character-fields.js";
import { createAnketaEditor, setEditorHtml, readEditor } from "../lib/editor.js";
import { HUMAN_TEMPLATE } from "../config/anketa-template.js";
import { HUMAN_FIELDS, hasHuman, canEditHuman } from "../lib/human.js";
import { startDraft } from "../lib/draft.js";

const setStatus = (t) => { $("uploadStatus").textContent = t; };
loadFonts();

const me = await userReady;
const id = new URLSearchParams(location.search).get("id");
let data = null;
if (id) {
  try {
    const snap = await getDoc(doc(db, "characters", id));
    if (snap.exists()) data = snap.data();
  } catch (e) { /* нет доступа */ }
}

if (!data) {
  $("notFound").classList.remove("hidden");
} else if (!canEditHuman(me, data)) {
  $("denied").classList.remove("hidden");
} else {
  $("editor").classList.remove("hidden");
  const existing = hasHuman(data);
  const src = data.human || {};
  $("heading").textContent = (existing ? "Людское обличие: " : "Новое людское обличие: ") + data.name;
  $("cancel").href = "god.html?id=" + id + (existing ? "&w=human" : "");

  buildFields({ fields: HUMAN_FIELDS, target: $("fields"), prefix: "hu-", source: src, setStatus });

  const quill = createAnketaEditor("#quill", setStatus);
  if (src.anketa) setEditorHtml(quill, src.anketa); else setEditorHtml(quill, HUMAN_TEMPLATE, true);

  const draft = startDraft({
    key: "human:" + id, uid: me.user.uid, quill, after: $("heading"),
    ids: HUMAN_FIELDS.map(([k]) => "hu-" + k)
  });

  $("saveBtn").onclick = async () => {
    $("error").textContent = "";
    const out = readFields(HUMAN_FIELDS, "hu-");
    out.anketa = readEditor(quill).html;
    if (out.anketa.length > 150000) { $("error").textContent = "Анкета слишком большая."; return; }
    const has = Object.values(out).some(Boolean);
    $("saveBtn").disabled = true;
    try {
      await updateDoc(doc(db, "characters", id), {
        human: has ? out : deleteField(),
        updatedAt: serverTimestamp()
      });
      draft.clear();
      location.href = "god.html?id=" + id + (has ? "&w=human" : "");
    } catch (e) {
      $("error").textContent = "Не удалось сохранить: " + e.message;
      $("saveBtn").disabled = false;
    }
  };

  if (existing) {
    $("deleteBtn").classList.remove("hidden");
    $("deleteBtn").onclick = async () => {
      if (!confirm("Удалить людское обличие? Его имя, арты и анкета пропадут.")) return;
      try {
        await updateDoc(doc(db, "characters", id), { human: deleteField(), updatedAt: serverTimestamp() });
        draft.clear();
        location.href = "god.html?id=" + id;
      } catch (e) {
        $("error").textContent = "Не удалось удалить: " + e.message;
      }
    };
  }
}