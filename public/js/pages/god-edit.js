// Редактор обычной анкеты персонажа (edit/god-edit.html). Версии (заражение, Слияние…) здесь НЕ правятся:
// их правит edit/version-edit.html (только те, кому это разрешено в реестре).
// Нового персонажа админ создаёт сразу или отправляет заявкой (галочка); участник — только заявкой.
import { userReady } from "../core/header.js";
import { db, tgPush } from "../core/firebase.js";
import { pushNotice, adminUids } from "../core/notify.js";
import { collection, doc, getDoc, getDocs, addDoc, updateDoc, writeBatch, serverTimestamp } from "../core/sdk/firestore.js";
import { $ } from "../lib/dom.js";
import { loadFonts } from "../lib/fonts.js";
import { BASE_FIELDS, buildFields, readFields } from "../lib/character-fields.js";
import { createAnketaEditor, setEditorHtml, readEditor } from "../lib/editor.js";
import { ANKETA_TEMPLATE } from "../config/anketa-template.js";

const setStatus = (text) => { $("uploadStatus").textContent = text; };
loadFonts();

const me = await userReady;
const id = new URLSearchParams(location.search).get("id");
const isNew = !id;

// Править существующего может только админ; предложить нового — любой вошедший участник
if (!(me.isAdmin || (isNew && me.user))) {
  $("denied").classList.remove("hidden");
} else {
  $("editor").classList.remove("hidden");

  let data = {};
  if (id) {
    const snap = await getDoc(doc(db, "characters", id));
    if (snap.exists()) data = snap.data();
  }
  $("heading").textContent = id ? "Редактирование: " + (data.name || "") : (me.isAdmin ? "Новый Бог" : "Предложить персонажа");

  // Короткие поля: имя, титул, цитата, аватарка, арты (нужны для списка богов и галереи)
  buildFields({ fields: BASE_FIELDS, target: $("fields"), prefix: "f-", source: data, setStatus });

  // Владельцы персонажа (только админ; у заявки участника владельцем станет он сам)
  if (me.isAdmin) {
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
  } else {
    $("ownersBox").classList.add("hidden");
  }

  // Режим заявки: участник — всегда, админ — по галочке (только у нового персонажа)
  const wantsRequest = () => isNew && (!me.isAdmin || $("asRequest").checked);
  const syncMode = () => {
    $("commentBox").classList.toggle("hidden", !wantsRequest());
    $("saveBtn").textContent = wantsRequest() ? "Отправить на проверку" : "Сохранить";
  };
  if (isNew && me.isAdmin) {
    $("asRequestBox").classList.remove("hidden");
    $("asRequest").onchange = syncMode;
  }
  syncMode();

  // Редактор анкеты (у нового персонажа сразу с заготовкой)
  const quill = createAnketaEditor("#quill", setStatus);
  if (data.anketa) setEditorHtml(quill, data.anketa); else setEditorHtml(quill, ANKETA_TEMPLATE, true);

  // Отправить заявку на нового персонажа
  async function sendRequest(values) {
    const reqRef = doc(collection(db, "requests"));
    const batch = writeBatch(db);
    batch.set(reqRef, {
      type: "newchar",
      charName: values.name,
      authorUid: me.user.uid,
      authorNick: me.nick,
      data: values,
      comment: $("comment").value.trim(),
      status: "pending",
      createdAt: serverTimestamp()
    });
    const req = { id: reqRef.id, charId: "", charName: values.name, authorNick: me.nick, kind: "newchar" };
    pushNotice(batch, db, me.user.uid, "request_sent", req, me);                 // себе: «подана»
    for (const aid of await adminUids(db)) {                                      // другим админам: «новая заявка»
      if (aid !== me.user.uid) pushNotice(batch, db, aid, "request_new", req, me);
    }
    await batch.commit();
    await tgPush("request", reqRef.id);
  }

  // Сохранение
  $("saveBtn").onclick = async () => {
    $("error").textContent = "";
    const values = readFields(BASE_FIELDS, "f-");
    if (!values.name) { $("error").textContent = "Нужно хотя бы имя."; return; }

    values.anketa = readEditor(quill).html;
    if (values.anketa.length > 150000) { $("error").textContent = "Анкета слишком большая."; return; }
    values.ownerUids = me.isAdmin
      ? [...document.querySelectorAll("#owners input:checked")].map((i) => i.value)
      : [me.user.uid];

    $("saveBtn").disabled = true;
    try {
      if (wantsRequest()) {
        await sendRequest(values);
        location.href = "inbox.html";
        return;
      }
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