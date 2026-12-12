// Страница relation-edit.html
import { userReady } from "../core/header.js";
import { db } from "../core/firebase.js";
import { pushNotice, adminUids } from "../core/notify.js";
import { collection, doc, getDoc, getDocs, query, where, writeBatch, serverTimestamp } from "../core/sdk/firestore.js";
import { $ } from "../lib/dom.js";
import { createAnketaEditor } from "../lib/editor.js";
import { loadFonts } from "../lib/fonts.js";
import { cleanHtml } from "../lib/sanitize.js";
import { parseVer, entryFlag, entryVer, versionsOf, versionOf, getVersion, forcedOf, applyEditorTheme } from "../versions/engine.js";
import { startDraft } from "../lib/draft.js";

const setStatus = (text) => { $("uploadStatus").textContent = text; };
loadFonts();

const params = new URLSearchParams(location.search);
let entryVersion = parseVer(params.get("v"));   // версия, в которую попадёт новая запись (&v=…)
const charId = params.get("char");
const relId = params.get("id");
$("cancel").href = "god.html?id=" + charId + "&tab=relations";

const me = await userReady;

// Персонаж, откуда исходят отношения, и (при правке) сама запись
let ch = null, entry = null;
try {
  if (charId) {
    const s = await getDoc(doc(db, "characters", charId));
    if (s.exists()) ch = s.data();
  }
  if (ch && relId) {
    const s = await getDoc(doc(db, "characters", charId, "relations", relId));
    if (s.exists()) entry = s.data();
  }
} catch (e) { /* нет доступа */ }

// У персонажа версия включена навсегда: отношения всегда попадают в неё, в обычную форму добавить нельзя (даже по прямой ссылке)
if (ch && forcedOf(ch, charId)) entryVersion = forcedOf(ch, charId);

const isAdmin = me.isAdmin;
const isOwner = !!ch && !!me.isMember && (ch.ownerUids || []).includes(me.user.uid);
const allowed = !!ch && !!me.isMember && (isAdmin || isOwner) &&
  (!relId || (entry && (isAdmin || entry.authorUid === me.user.uid)));

if (!allowed) {
  $("denied").classList.remove("hidden");
} else {
  $("editor").classList.remove("hidden");
  applyEditorTheme(entry ? entryVer(entry) : entryVersion);
  $("heading").textContent = (relId ? "Правка отношений" : "Новые отношения") + " · " + ch.name;
  $("hint").textContent = relId
    ? "Если ты не играешь адресатом, после правки отношения снова уйдут на ответ его владельцу."
    : "Если ты играешь и тем персонажем, к которому привязываешь отношения, они появятся сразу. Иначе заявка уйдёт его владельцу.";
  $("title").value = entry ? entry.title || "" : "";
  if (isAdmin) $("asReqBox").classList.remove("hidden");

  // Список возможных адресатов (неархивные, кроме самого себя)
  const snap = await getDocs(query(collection(db, "characters"), where("archived", "==", false)));
  const targets = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((t) => t.id !== charId)
    .sort((a, b) => (a.name || "").localeCompare(b.name || ""));

  const sel = $("target");
  if (relId) {
    const o = document.createElement("option");
    o.value = entry.toId;
    o.textContent = entry.toName || "персонаж";
    sel.append(o);
    sel.disabled = true;
  } else {
    for (const t of targets) {
      const o = document.createElement("option");
      o.value = t.id;
      o.textContent = t.name;
      sel.append(o);
    }
  }

  // Версия адресата: если у выбранного персонажа есть версии (заражённая, Слияние, Дробление…), отношения можно привязать к ним
  const verSel = $("targetVer");
  const fillVersions = () => {
    verSel.innerHTML = "";
    const t = targets.find((x) => x.id === sel.value);
    const ids = t ? versionsOf(t) : [];
    $("targetVerBox").classList.toggle("hidden", !!relId || ids.length === 0);   // при правке адресат не меняется
    if (!t || ids.length === 0) return;
    const base = document.createElement("option");
    base.value = "";
    base.textContent = "Обычная версия · " + (t.name || "");
    verSel.append(base);
    for (const vid of ids) {
      const o = document.createElement("option");
      o.value = vid;
      o.textContent = getVersion(vid).label + " · " + versionOf(t, vid).name;
      verSel.append(o);
    }
  };
  if (!relId) { sel.onchange = fillVersions; fillVersions(); }

  const quill = createAnketaEditor("#quill", setStatus);
  if (entry) quill.clipboard.dangerouslyPasteHTML(cleanHtml(entry.html));

  // Черновик: у правки — свой для записи, у новых отношений — по персонажу и версии
  const draft = startDraft({
    key: "rel:" + charId + ":" + (relId || "new:" + (entryVersion || "")), uid: me.user.uid, quill, after: $("heading"),
    ids: relId ? ["title"] : ["title", "target", "targetVer"]
  });

  $("saveBtn").onclick = async () => {
    $("error").textContent = "";
    const empty = quill.getText().trim() === "" && !quill.root.querySelector("img");
    if (empty) { $("error").textContent = "Опиши отношения."; return; }
    if (!relId && !sel.value) { $("error").textContent = "Выбери персонажа."; return; }

    const html = cleanHtml(quill.root.innerHTML);
    const title = $("title").value.trim();
    const asReq = isAdmin && $("asReq").checked;   // админ отправляет отношения на проверку

    $("saveBtn").disabled = true;
    try {
      const toId = relId ? entry.toId : sel.value;
      // адресат: имя, аватарка, версия, владельцы
      const found = targets.find((t) => t.id === toId);
      const toVer = relId ? entry.toVer || "" : parseVer(verSel.value);   // версия адресата ("" — обычная)
      const tv = found ? versionOf(found, toVer) : null;                 // имя и аватарка именно этой версии
      const toName = relId ? entry.toName : tv.name;
      const toAvatar = tv ? tv.avatar || "" : (entry ? entry.toAvatar || "" : "");
      const targetOwners = found ? found.ownerUids || [] : [];
      const ownsTarget = targetOwners.includes(me.user.uid);   // я играю и адресатом тожеgit 

      const batch = writeBatch(db);
      let relRef, status, notify;

      if (relId) {
        relRef = doc(db, "characters", charId, "relations", relId);
        status = asReq ? "pending" : (isAdmin ? entry.status : (ownsTarget ? "approved" : "pending"));
        notify = asReq || (!isAdmin && !ownsTarget && entry.status !== "pending");
        batch.update(relRef, { title, html, status, updatedAt: serverTimestamp() });
      } else {
        relRef = doc(collection(db, "characters", charId, "relations"));
        const auto = !asReq && (isAdmin || ownsTarget);
        status = auto ? "approved" : "pending";
        notify = !auto;
        batch.set(relRef, {
          ...entryFlag(entryVersion),
          toId, toName, toAvatar, toVer, title, html, status,
          author: me.nick,
          authorUid: me.user.uid,
          createdAt: serverTimestamp()
        });
      }

      if (notify) {
        const req = {
          id: relRef.id, charId, charName: ch.name,
          authorNick: me.nick, toId, toName
        };
        // себе: «подана»; владельцу адресата: «новая заявка»
        pushNotice(batch, db, me.user.uid, "relation_sent", req, me);
        const notSelf = (list) => list.filter((u) => u !== me.user.uid);
        let recipients = notSelf(targetOwners);
        if (!recipients.length) recipients = notSelf(await adminUids(db));
        if (!recipients.length) recipients = [me.user.uid];
        for (const uid of recipients) {
          pushNotice(batch, db, uid, "relation_new", req, me);
        }
      }

      await batch.commit();
      draft.clear();
      location.href = "god.html?id=" + charId + "&tab=relations" + (entryVersion ? "&v=" + entryVersion : "");
    } catch (e) {
      $("error").textContent = "Не удалось сохранить: " + e.message;
      $("saveBtn").disabled = false;
    }
  };
}
  
