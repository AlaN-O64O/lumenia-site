// Редактор обычной анкеты персонажа (edit/god-edit.html). Версии (заражение, Слияние…) здесь НЕ правятся:
// их правит edit/version-edit.html (только те, кому это разрешено в реестре).
import { userReady } from "../core/header.js";
import { db } from "../core/firebase.js";
import { collection, doc, getDoc, getDocs, addDoc, updateDoc, serverTimestamp } from "../core/sdk/firestore.js";
import { $ } from "../lib/dom.js";
import { loadFonts } from "../lib/fonts.js";
import { BASE_FIELDS, buildFields, readFields } from "../lib/character-fields.js";
import { createAnketaEditor, setEditorHtml, readEditor } from "../lib/editor.js";
import { ANKETA_TEMPLATE } from "../config/anketa-template.js";

const setStatus = (text) => { $("uploadStatus").textContent = text; };
loadFonts();

const me = await userReady;
if (!me.isAdmin) {
  $("denied").classList.remove("hidden");
} else {
  $("editor").classList.remove("hidden");

  const id = new URLSearchParams(location.search).get("id");
  let data = {};
  if (id) {
    const snap = await getDoc(doc(db, "characters", id));
    if (snap.exists()) data = snap.data();
  }
  $("heading").textContent = id ? "Редактирование: " + (data.name || "") : "Новый Бог";

  // Короткие поля: имя, титул, цитата, аватарка, арты (нужны для списка богов и галереи)
  buildFields({ fields: BASE_FIELDS, target: $("fields"), prefix: "f-", source: data, setStatus });

  // Владельцы персонажа (хранятся по аккаунту, поэтому имя можно менять)
  const usersSnap = await getDocs(collection(db, "users"));
  const current = data.ownerUids || [];
  const people = usersSnap.docs.map((d) => ({ uid: d.id, nick: d.data().nick || "?" }));
  current.forEach((u) => {
    if (!people.some((p) => p.uid === u)) people.push({ uid: u, nick: "(аккаунт не найден)" });
  });
  people.sort((a, b) => a.nick.localeCompare(b.nick));
  for (const p of people) {
    const lab = document.createElement("label");
    lab.className = "check";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.value = p.uid;
    cb.checked = current.includes(p.uid);
    lab.append(cb, " " + p.nick);
    $("owners").append(lab);
  }

  // Редактор анкеты (у нового персонажа сразу с заготовкой)
  const quill = createAnketaEditor("#quill", setStatus);
  if (data.anketa) setEditorHtml(quill, data.anketa); else setEditorHtml(quill, ANKETA_TEMPLATE, true);

  // Сохранение
  $("saveBtn").onclick = async () => {
    $("error").textContent = "";
    const values = readFields(BASE_FIELDS, "f-");
    if (!values.name) { $("error").textContent = "Нужно хотя бы имя."; return; }

    values.anketa = readEditor(quill).html;
    values.ownerUids = [...document.querySelectorAll("#owners input:checked")].map((i) => i.value);

    $("saveBtn").disabled = true;
    try {
      let savedId = id;
      if (id) {
        await updateDoc(doc(db, "characters", id), { ...values, updatedAt: serverTimestamp() });
      } else {
        const ref = await addDoc(collection(db, "characters"),
          { ...values, archived: false, createdAt: serverTimestamp() });
        savedId = ref.id;
      }
      location.href = "god.html?id=" + savedId;
    } catch (e) {
      $("error").textContent = "Не удалось сохранить: " + e.message;
      $("saveBtn").disabled = false;
    }
  };

  // Архив (только при редактировании)
  if (id) {
    const btn = $("archiveBtn");
    btn.classList.remove("hidden");
    btn.textContent = data.archived ? "Вернуть из архива" : "В архив";
    btn.onclick = async () => {
      try {
        await updateDoc(doc(db, "characters", id), { archived: !data.archived });
        location.href = "gods.html";
      } catch (e) {
        $("error").textContent = "Не удалось: " + e.message;
      }
    };
  }
}
