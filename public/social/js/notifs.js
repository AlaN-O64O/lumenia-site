// Уведомления: soc_notifs/{uid кому}/items. Создаёт тот, кто совершил действие.
import { db } from "../../js/core/firebase.js";
import {
  collection, doc, setDoc, updateDoc, deleteDoc, writeBatch, onSnapshot, query, where, orderBy, limit, serverTimestamp
} from "../../js/core/sdk/firestore.js";
import { charById, allCharacters } from "./characters.js";
import { ctx } from "./state.js";

const items = (uid) => collection(db, "soc_notifs", uid, "items");

// Уведомить всех владельцев персонажа forChar. Ошибки не мешают самому действию.
export function notify(type, actorChar, forChar, postId = "", text = "") {
  if (!forChar || actorChar === forChar) return;
  (charById(forChar)?.ownerUids || []).forEach((uid) => {
    setDoc(doc(items(uid), [type, actorChar, forChar, postId].join("_")), {
      forChar, type, actorChar, actorUid: ctx.me.uid, postId,
      text: (text || "").slice(0, 200), read: false, createdAt: serverTimestamp()
    }).catch((e) => console.warn("Уведомление:", e));
  });
}

const fail = (e) => console.warn("Уведомления:", e);
export const watchUnread = (fn) =>
  onSnapshot(query(items(ctx.me.uid), where("read", "==", false)), (s) => fn(s.size), fail);
export const watchNotifs = (fn) => onSnapshot(query(items(ctx.me.uid), orderBy("createdAt", "desc"), limit(50)),
  (s) => fn(s.docs.map((d) => ({ id: d.id, ...d.data() }))), fail);
export const markNotif = (id) => updateDoc(doc(items(ctx.me.uid), id), { read: true }).catch(fail);
export const removeNotif = (id) => deleteDoc(doc(items(ctx.me.uid), id)).catch(fail);
export function markAll(list) {
  const batch = writeBatch(db);
  list.filter((n) => !n.read).forEach((n) => batch.update(doc(items(ctx.me.uid), n.id), { read: true }));
  return batch.commit().catch(fail);
}

// «@Имя» в тексте: уведомляем упомянутых (после имени не должно быть буквы или цифры)
export function notifyMentions(text, actorChar, postId) {
  allCharacters().forEach((c) => {
    const name = c.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp("@" + name + "(?![\\p{L}\\p{N}])", "iu").test(text)) notify("mention", actorChar, c.id, postId, text);
  });
}
