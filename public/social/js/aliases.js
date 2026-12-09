// Имя и фото собеседника «только для меня и только в чатах»: soc_aliases/{мойUid}_{charId}
import { db } from "../../js/core/firebase.js";
import { collection, doc, getDocs, setDoc, deleteDoc, query, where, serverTimestamp } from "../../js/core/sdk/firestore.js";

const map = new Map();           // charId → { name, avatar }

export async function loadAliases(uid) {
  const snap = await getDocs(query(collection(db, "soc_aliases"), where("ownerUid", "==", uid)));
  map.clear();
  snap.docs.forEach((d) => { const v = d.data(); map.set(v.charId, { name: v.name || "", avatar: v.avatar || "" }); });
}

// Персонаж так, как я вижу его в чатах
export function shown(c) {
  const a = c && map.get(c.id);
  return a ? { ...c, name: a.name || c.name, avatar: a.avatar || c.avatar } : c;
}
export const aliasOf = (id) => map.get(id) || { name: "", avatar: "" };

export async function saveAlias(uid, charId, name, avatar) {
  const ref = doc(db, "soc_aliases", uid + "_" + charId);
  if (!name && !avatar) {
    if (map.has(charId)) { await deleteDoc(ref); map.delete(charId); }
    return;
  }
  await setDoc(ref, { ownerUid: uid, charId, name, avatar, updatedAt: serverTimestamp() });
  map.set(charId, { name, avatar });
}