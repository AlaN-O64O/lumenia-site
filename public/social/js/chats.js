// Личные чаты: soc_chats, soc_chats/{id}/messages, soc_reads. Id чата = два charId по порядку через «_».
import { db } from "../../js/core/firebase.js";
import {
  collection, doc, getDoc, getDocs, setDoc, writeBatch, onSnapshot,
  query, where, orderBy, limit, startAfter, serverTimestamp
} from "../../js/core/sdk/firestore.js";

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
const uidsOf = (ids) => [...new Set(ids.flatMap((i) => charById(i)?.ownerUids || []))];
const chatRef = (id) => doc(db, "soc_chats", id);
const note = (batch, id, charId, ownerUid, text) =>
  batch.set(doc(msgs(id)), { charId, ownerUid, type: "system", text, createdAt: serverTimestamp() });

export const watchChat = (id, fn, onError) =>
  onSnapshot(chatRef(id), (d) => fn(d.data()), onError);

export async function createGroup({ creator, ownerUid, ids, name, avatar }) {
  const ref = doc(collection(db, "soc_chats"));
  const members = [creator.id, ...ids];
  const text = creator.name + " создал(а) группу";
  await setDoc(ref, {
    type: "group", name, avatar, members, memberUids: uidsOf(members),
    creatorChar: creator.id, admins: [creator.id], adminUids: uidsOf([creator.id]),
    lastMessage: { text, charId: creator.id }, lastAt: serverTimestamp(), createdAt: serverTimestamp()
  });
  const batch = writeBatch(db);
  note(batch, ref.id, creator.id, ownerUid, text);
  await batch.commit();
  return ref.id;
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
