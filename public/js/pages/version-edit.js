// Редактор версии персонажа (edit/version-edit.html?id=<персонаж>&v=<id версии из реестра>).
// Один редактор на ВСЕ версии: заражение, Слияние и любые новые из js/config/character-features.js.
// Подписи, цвета и «кто может править» берутся из реестра.
import { userReady } from "../core/header.js";
import { db } from "../core/firebase.js";
import { doc, getDoc, updateDoc, serverTimestamp, deleteField } from "../core/sdk/firestore.js";
import { $ } from "../lib/dom.js";
import { loadFonts } from "../lib/fonts.js";
import { buildFields, readFields } from "../lib/character-fields.js";
import { createAnketaEditor, setEditorHtml, readEditor } from "../lib/editor.js";
import { ANKETA_TEMPLATE } from "../config/anketa-template.js";
import { versionList, getVersion, dataOf, fieldKey, appliesTo, canEditVersion, applyEditorTheme } from "../versions/engine.js";
import { startDraft } from "../lib/draft.js";

const setStatus = (text) => { $("uploadStatus").textContent = text; };
loadFonts();

// Какая версия открыта. Нет или незнакомая — первая из реестра.
const params = new URLSearchParams(location.search);
const V = getVersion(params.get("v")) || versionList[0];
const T = V.texts;
const MODE = V.id;

document.body.className = V.cls + "-page";
$("editor").classList.add(V.cls);
document.title = T.pageTitle;
$("anketaLabel").textContent = T.anketa;
$("deleteBtn").textContent = T.del;
$("hint").textContent = "Это отдельная версия того же персонажа. Имя можно поменять — оно покажется вместо обычного (пусто — останется обычное). " +
  "Аватарка и арты: пусто — возьмутся обычные. Если стереть вообще всё и сохранить, версия удалится.";
$("noApply").textContent = T.notApplicable;

const FIELDS = [
  ["name", T.name + ". Пусто — останется обычное имя", "input"],
  ["title", T.title, "input"],
  ["quote", T.quote, "input"],
  ["avatar", "Аватарка (ссылка или кнопка загрузки). Пусто — возьмётся обычная", "input"],
  ["arts", "Арты (ссылки, каждая с новой строки, или кнопка загрузки). Пусто — возьмутся обычные", "area"]
];

const me = await userReady;
const id = params.get("id");

let data = null;
if (id) {
  const snap = await getDoc(doc(db, "characters", id));
  if (snap.exists()) data = snap.data();
}

if (!canEditVersion(V, me, data)) {
  $("denied").classList.remove("hidden");
} else if (!data) {
  $("notFound").classList.remove("hidden");
} else if (!appliesTo(V, id)) {
  $("noApply").classList.remove("hidden");
} else {
  $("editor").classList.remove("hidden");
  applyEditorTheme(MODE);   // фоновые украшения версии (осколки, пламя…), как на странице персонажа
  const existing = dataOf(data, MODE);
  const inf = existing || {};
  $("heading").textContent = (existing ? T.heading : T.headingNew) + data.name;
  $("cancel").href = "god.html?id=" + id + (existing ? "&v=" + MODE : "");

  buildFields({ fields: FIELDS, target: $("fields"), prefix: "fi-", source: inf, setStatus });

  // У новой версии анкета сразу с заготовкой — такой же, как у обычной анкеты
  const quill = createAnketaEditor("#quill", setStatus);
  if (inf.anketa) setEditorHtml(quill, inf.anketa); else setEditorHtml(quill, ANKETA_TEMPLATE, true);

  const draft = startDraft({
    key: "ver:" + id + ":" + MODE, uid: me.user.uid, quill, after: $("heading"),
    ids: FIELDS.map(([k]) => "fi-" + k)
  });

  // Сохранение
  $("saveBtn").onclick = async () => {
    $("error").textContent = "";
    const out = readFields(FIELDS, "fi-");
    out.anketa = readEditor(quill).html;

    const has = Object.values(out).some(Boolean);
    $("saveBtn").disabled = true;
    try {
      await updateDoc(doc(db, "characters", id), {
        [fieldKey(MODE)]: has ? out : deleteField(),   // всё пусто — версия удаляется
        updatedAt: serverTimestamp()
      });
      draft.clear();
      location.href = "god.html?id=" + id + (has ? "&v=" + MODE : "");
    } catch (e) {
      $("error").textContent = "Не удалось сохранить: " + e.message;
      $("saveBtn").disabled = false;
    }
  };

  // Удалить версию целиком (записи лора/отношений этой версии остаются в базе, их можно удалить на странице)
  if (existing) {
    const del = $("deleteBtn");
    del.classList.remove("hidden");
    del.onclick = async () => {
      if (!confirm(T.confirmDel)) return;
      try {
        await updateDoc(doc(db, "characters", id), { [fieldKey(MODE)]: deleteField(), updatedAt: serverTimestamp() });
        draft.clear();
        location.href = "god.html?id=" + id;
      } catch (e) {
        $("error").textContent = "Не удалось удалить: " + e.message;
      }
    };
  }
}
