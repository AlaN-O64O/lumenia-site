// Чаты: soc_chats, soc_chats/{id}/messages, soc_reads, soc_invites. Id личного чата = два charId по порядку через «_».
// Личный чат между чужими персонажами начинается с заявки (state: pending), пока её не примут, писать нельзя.
import { db } from "../../js/core/firebase.js";
import {
  collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, onSnapshot,
  query, where, orderBy, limit, startAfter, arrayUnion, serverTimestamp
} from "../../js/core/sdk/firestore.js";
import { charById } from "./characters.js";
import { notify } from "./notifs.js";

export const dmId = (a, b) => [a, b].sort().join("_");
const msgs = (id) => collection(db, "soc_chats", id, "messages");
const chatRef = (id) => doc(db, "soc_chats", id);
const fail = (e) => console.error("Чаты:", e);
export const uidsOf = (ids) => [...new Set(ids.flatMap((i) => charById(i)?.ownerUids || []))];
// Служебная запись группы. Правила пускают её только вместе с изменением самой группы в том же пакете
// и с тем же текстом, что в lastMessage (поэтому текст обрезается так же, до 100 символов).
const LAST = 100;
const note = (batch, id, charId, ownerUid, text) =>
  batch.set(doc(msgs(id)), { charId, ownerUid, type: "system", text: text.slice(0, LAST), createdAt: serverTimestamp() });
const dmBase = (a, b, state, last) => ({
  type: "dm", members: [a.id, b.id].sort(), memberUids: [...new Set([...a.ownerUids, ...b.ownerUids])],
  state, initiator: a.id, lastMessage: last, lastAt: serverTimestamp(), createdAt: serverTimestamp()
});

// ---- Списки и сообщения ----
export const watchChats = (uid, fn) => onSnapshot(
  query(collection(db, "soc_chats"), where("memberUids", "array-contains", uid)),
  (s) => fn(s.docs.map((d) => ({ id: d.id, ...d.data() }))), fail);

// Отметки «прочитано» у каждого человека свои (документ «чат_персонаж_uid»), чужие читать нельзя.
// Старые отметки без uid в конце тоже попадают сюда (если их ставил я) — берём самую свежую.
export const watchReads = (charId, uid, fn) => onSnapshot(
  query(collection(db, "soc_reads"), where("ownerUid", "==", uid), where("charId", "==", charId)),
  (s) => {
    const map = new Map();
    for (const d of s.docs) {
      const t = d.data().readAt?.toMillis() ?? Date.now();
      if (t > (map.get(d.data().chatId) ?? 0)) map.set(d.data().chatId, t);
    }
    fn(map);
  }, fail);

export const markRead = (chatId, charId, ownerUid) =>
  setDoc(doc(db, "soc_reads", chatId + "_" + charId + "_" + ownerUid), { chatId, charId, ownerUid, readAt: serverTimestamp() }).catch(fail);

export const watchMessages = (id, fn) =>
  onSnapshot(query(msgs(id), orderBy("createdAt", "desc"), limit(50)), (s) => fn(s.docs), fail);

export const olderMessages = async (id, oldest) =>
  (await getDocs(query(msgs(id), orderBy("createdAt", "desc"), startAfter(oldest), limit(50)))).docs;

export function sendMessage(id, charId, ownerUid, text, image = "") {
  const batch = writeBatch(db);
  batch.set(doc(msgs(id)), { charId, ownerUid, type: "text", text, ...(image && { image }), createdAt: serverTimestamp() });
  batch.update(chatRef(id), { lastMessage: { text: text.slice(0, 100) || "📷 Фото", charId }, lastAt: serverTimestamp() });
  return batch.commit();
}

export const watchChat = (id, fn, onError) => onSnapshot(chatRef(id), (d) => fn(d.data()), onError);

// ---- Личные чаты ----
// chat | free (оба персонажа мои) | blocked (меня добавили в ЧС) | none (нужна заявка)
export async function getDmState(a, b, uid) {
  if ((await getDoc(chatRef(dmId(a.id, b.id)))).exists()) return "chat";
  if (b.ownerUids.includes(uid)) return "free";
  if ((await getDoc(doc(db, "soc_blocks", b.id + "_" + a.id))).exists()) return "blocked";
  return "none";
}

// Чат между двумя МОИМИ персонажами: заявка не нужна
export async function openDm(a, b) {
  const id = dmId(a.id, b.id);
  if (!(await getDoc(chatRef(id))).exists()) await setDoc(chatRef(id), dmBase(a, b, "active", { text: "", charId: "" }));
  return id;
}

// Заявка: чат появляется у обоих сразу, но писать в нём нельзя, пока не примут. text = первое сообщение (необязательно).
export async function requestDm(a, b, uid, text) {
  const id = dmId(a.id, b.id);
  const batch = writeBatch(db);
  batch.set(chatRef(id), dmBase(a, b, "pending", { text: text.slice(0, 100), charId: text ? a.id : "" }));
  if (text) batch.set(doc(msgs(id)), { charId: a.id, ownerUid: uid, type: "text", text, createdAt: serverTimestamp() });
  await batch.commit();
  notify("dmreq", a.id, b.id, "", text);
  return id;
}

// me = мой персонаж (тот, кому написали)
export async function answerDm(chat, me, accept) {
  await updateDoc(chatRef(chat.id), { state: accept ? "active" : "declined" });
  if (accept) notify("dmok", me.id, chat.initiator);
}

export async function reRequest(chatId, me, other) {
  await updateDoc(chatRef(chatId), { state: "pending" });
  notify("dmreq", me.id, other.id, "", "");
}

// ---- Группы ----
export async function createGroup({ creator, ownerUid, name, avatar, about }) {
  const ref = doc(collection(db, "soc_chats"));
  const text = (creator.name + " создал(а) группу").slice(0, LAST);
  const batch = writeBatch(db);   // группа и запись «создал(а)» — одним пакетом
  batch.set(ref, {
    type: "group", name, avatar, about, members: [creator.id], memberUids: uidsOf([creator.id]),
    creatorChar: creator.id, admins: [creator.id], adminUids: uidsOf([creator.id]),
    lastMessage: { text, charId: creator.id }, lastAt: serverTimestamp(), createdAt: serverTimestamp()
  });
  note(batch, ref.id, creator.id, ownerUid, text);
  await batch.commit();
  return ref.id;
}

// Изменение группы + системное сообщение одним пакетом. data: name, avatar, about, members, admins.
export function changeGroup(id, charId, ownerUid, data, text) {
  const patch = { ...data, lastMessage: { text: text.slice(0, LAST), charId }, lastAt: serverTimestamp() };
  if (data.members) patch.memberUids = uidsOf(data.members);
  if (data.admins) patch.adminUids = uidsOf(data.admins);
  const batch = writeBatch(db);
  batch.update(chatRef(id), patch);
  note(batch, id, charId, ownerUid, text);
  return batch.commit();
}

// Добавить ОДНОГО (взаимная подписка). cur = { members, memberUids }, после успеха обновляется.
export async function addMember(id, actor, ownerUid, cur, newId) {
  const members = [...cur.members, newId];
  const memberUids = [...new Set([...cur.memberUids, ...(charById(newId)?.ownerUids || [])])];
  const text = actor.name + " добавил(а): " + (charById(newId)?.name || "персонаж");
  const batch = writeBatch(db);
  batch.update(chatRef(id), { members, memberUids, lastMessage: { text: text.slice(0, LAST), charId: actor.id }, lastAt: serverTimestamp() });
  note(batch, id, actor.id, ownerUid, text);
  await batch.commit();
  cur.members = members;
  cur.memberUids = memberUids;
}

// ---- Приглашения в группу ----
// Приходит сообщением в личный чат. Если чата нет, оно становится первым сообщением заявки на чат.
export async function inviteToGroup({ groupId, groupName, actor, target, uid }) {
  const inv = doc(db, "soc_invites", groupId + "_" + target.id);
  if ((await getDoc(inv)).exists()) await deleteDoc(inv);
  const id = dmId(actor.id, target.id);
  const dm = await getDoc(chatRef(id));
  const state = dm.exists() ? dm.data().state || "active" : "none";
  if (state === "pending" || state === "declined") throw new Error("Личный чат с этим персонажем ещё не принят");
  const text = "Приглашение в группу «" + groupName + "»";
  const batch = writeBatch(db);
  batch.set(inv, { groupId, charId: target.id, inviterChar: actor.id, ownerUid: uid, createdAt: serverTimestamp() });
  if (state === "none") batch.set(chatRef(id), dmBase(actor, target, "pending", { text: text.slice(0, 100), charId: actor.id }));
  batch.set(doc(msgs(id)), { charId: actor.id, ownerUid: uid, type: "invite", text, groupId, createdAt: serverTimestamp() });
  if (state === "active") batch.update(chatRef(id), { lastMessage: { text: text.slice(0, 100), charId: actor.id }, lastAt: serverTimestamp() });
  await batch.commit();
  if (state === "none") notify("dmreq", actor.id, target.id, "", text);
}

export async function inviteExists(groupId, charId) {
  return (await getDoc(doc(db, "soc_invites", groupId + "_" + charId))).exists();
}

export async function joinGroup(groupId, me, uid) {
  const text = me.name + " вступил(а) в группу";
  const batch = writeBatch(db);
  batch.update(chatRef(groupId), {
    members: arrayUnion(me.id), memberUids: arrayUnion(...me.ownerUids),
    lastMessage: { text: text.slice(0, LAST), charId: me.id }, lastAt: serverTimestamp()
  });
  note(batch, groupId, me.id, uid, text);
  await batch.commit();
  await deleteDoc(doc(db, "soc_invites", groupId + "_" + me.id)).catch(() => {});
}