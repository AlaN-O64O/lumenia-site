// Личные чаты: soc_chats, soc_chats/{id}/messages, soc_reads. Id чата = два charId по порядку через «_».
import { db } from "../../js/core/firebase.js";
import {
  collection, doc, getDoc, getDocs, setDoc, writeBatch, onSnapshot,
  query, where, orderBy, limit, startAfter, serverTimestamp, updateDoc, deleteDoc
} from "../../js/core/sdk/firestore.js";
import { notify } from "./notifs.js";

import { charById } from "./characters.js";

export const dmId = (a, b) => [a, b].sort().join("_");
const msgs = (id) => collection(db, "soc_chats", id, "messages");
const fail = (e) => console.error("Чаты:", e);

export async function openDm(a, b) {
  const id = dmId(a.id, b.id);
  const ref = doc(db, "soc_chats", id);
  if (!(await getDoc(ref)).exists()) {
    await setDoc(ref, {
      type: "dm", members: [a.id, b.id].sort(),
      memberUids: [...new Set([...a.ownerUids, ...b.ownerUids])],
      lastMessage: { text: "", charId: "" }, lastAt: serverTimestamp(), createdAt: serverTimestamp()
    });
  }
  return id;
}

export const watchChats = (uid, fn) => onSnapshot(
  query(collection(db, "soc_chats"), where("memberUids", "array-contains", uid)),
  (s) => fn(s.docs.map((d) => ({ id: d.id, ...d.data() }))), fail);

// Отметки «прочитано» персонажа: Map(chatId → время в мс)
export const watchReads = (charId, fn) => onSnapshot(
  query(collection(db, "soc_reads"), where("charId", "==", charId)),
  (s) => fn(new Map(s.docs.map((d) => [d.data().chatId, d.data().readAt?.toMillis() ?? Date.now()]))), fail);

export const markRead = (chatId, charId, ownerUid) =>
  setDoc(doc(db, "soc_reads", chatId + "_" + charId), { chatId, charId, ownerUid, readAt: serverTimestamp() }).catch(fail);

export const watchMessages = (id, fn) =>
  onSnapshot(query(msgs(id), orderBy("createdAt", "desc"), limit(50)), (s) => fn(s.docs), fail);

export const olderMessages = async (id, oldest) =>
  (await getDocs(query(msgs(id), orderBy("createdAt", "desc"), startAfter(oldest), limit(50)))).docs;

export function sendMessage(id, charId, ownerUid, text, image = "") {
  const batch = writeBatch(db);
  batch.set(doc(msgs(id)), { charId, ownerUid, type: "text", text, ...(image && { image }), createdAt: serverTimestamp() });
  batch.update(doc(db, "soc_chats", id), { lastMessage: { text: text.slice(0, 100) || "📷 Фото", charId }, lastAt: serverTimestamp() });
  return batch.commit();
}

// ---- Группы ----
export const uidsOf = (ids) => [...new Set(ids.flatMap((i) => charById(i)?.ownerUids || []))];
const chatRef = (id) => doc(db, "soc_chats", id);
const note = (batch, id, charId, ownerUid, text) =>
  batch.set(doc(msgs(id)), { charId, ownerUid, type: "system", text, createdAt: serverTimestamp() });

export const watchChat = (id, fn, onError) =>
  onSnapshot(chatRef(id), (d) => fn(d.data()), onError);

export async function createGroup({ creator, ownerUid, ids, name, avatar }) {
  const ref = doc(collection(db, "soc_chats"));
  const text = creator.name + " создал(а) группу";
  await setDoc(ref, {
    type: "group", name, avatar, members: [creator.id], memberUids: uidsOf([creator.id]),
    creatorChar: creator.id, admins: [creator.id], adminUids: uidsOf([creator.id]),
    lastMessage: { text, charId: creator.id }, lastAt: serverTimestamp(), createdAt: serverTimestamp()
  });
  const batch = writeBatch(db);
  note(batch, ref.id, creator.id, ownerUid, text);
  await batch.commit();
  // остальных добавляем по одному: правила проверяют взаимную подписку каждого
  const cur = { members: [creator.id], memberUids: uidsOf([creator.id]) };
  const failed = [];
  for (const nid of ids) {
    try { await addMember(ref.id, creator, ownerUid, cur, nid); }
    catch (e) { console.error(e); failed.push(charById(nid)?.name || "персонаж"); }
  }
  return { id: ref.id, failed };
}

// Добавить ОДНОГО участника. cur = { members, memberUids } (после успеха обновляется)
export async function addMember(id, actor, ownerUid, cur, newId) {
  const members = [...cur.members, newId];
  const memberUids = [...new Set([...cur.memberUids, ...(charById(newId)?.ownerUids || [])])];
  const text = actor.name + " добавил(а): " + (charById(newId)?.name || "персонаж");
  const batch = writeBatch(db);
  batch.update(chatRef(id), { members, memberUids, lastMessage: { text: text.slice(0, 100), charId: actor.id }, lastAt: serverTimestamp() });
  note(batch, id, actor.id, ownerUid, text);
  await batch.commit();
  cur.members = members;
  cur.memberUids = memberUids;
}

// Изменение группы + системное сообщение одним пакетом. data: name, avatar, members, admins.
export function changeGroup(id, charId, ownerUid, data, text) {
  const patch = { ...data, lastMessage: { text: text.slice(0, 100), charId }, lastAt: serverTimestamp() };
  if (data.members) patch.memberUids = uidsOf(data.members);
  if (data.admins) patch.adminUids = uidsOf(data.admins);
  const batch = writeBatch(db);
  batch.update(chatRef(id), patch);
  note(batch, id, charId, ownerUid, text.slice(0, 2000));
  return batch.commit();
}

// ---- Заявки на личный чат (soc_dm_requests, id: «от_кому») ----
const reqRef = (a, b) => doc(db, "soc_dm_requests", a + "_" + b);

// a = мой персонаж, b = собеседник. Состояния: chat | free | accepted | incoming | sent | declined | none
export async function getDmState(a, b, uid) {
  if (b.ownerUids.includes(uid)) return { state: "free" };          // оба персонажа мои: заявка не нужна
  if ((await getDoc(doc(db, "soc_chats", dmId(a.id, b.id)))).exists()) return { state: "chat" };
  const [mine, theirs] = await Promise.all([getDoc(reqRef(a.id, b.id)), getDoc(reqRef(b.id, a.id))]);
  const pick = (s) => (s.exists() ? { id: s.id, ...s.data() } : null);
  const m = pick(mine), t = pick(theirs);
  if (m?.status === "accepted" || t?.status === "accepted") return { state: "accepted" };
  if (t?.status === "pending") return { state: "incoming", req: t };
  if (m) return { state: m.status === "declined" ? "declined" : "sent" };
  return { state: "none" };
}

export async function sendRequest(from, to, ownerUid, text, replace = false) {
  if (replace) await deleteDoc(reqRef(from.id, to.id));
  await setDoc(reqRef(from.id, to.id), {
    fromChar: from.id, toChar: to.id, fromUid: ownerUid, toUids: to.ownerUids,
    status: "pending", text, createdAt: serverTimestamp()
  });
  notify("dmreq", from.id, to.id, "", text);
}

export const watchIncoming = (uid, fn) => onSnapshot(
  query(collection(db, "soc_dm_requests"), where("toUids", "array-contains", uid)),
  (s) => fn(s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((r) => r.status === "pending")), fail);

export async function answerRequest(req, accept) {
  const from = charById(req.fromChar), to = charById(req.toChar);
  if (!from || !to) throw new Error("Персонаж не найден");
  await updateDoc(doc(db, "soc_dm_requests", req.id), { status: accept ? "accepted" : "declined" });
  if (accept) { await openDm(from, to); notify("dmok", to.id, from.id); }
}