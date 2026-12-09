// Подписки (soc_follows) и чёрный список (soc_blocks). Id документа: «кто_кого».
import { notify } from "./notifs.js";
import { db } from "../../js/core/firebase.js";
import {
  collection, doc, getDoc, getDocs, setDoc, deleteDoc, query, where, getCountFromServer, serverTimestamp
} from "../../js/core/sdk/firestore.js";

const followRef = (a, b) => doc(db, "soc_follows", a + "_" + b);
const blockRef = (a, b) => doc(db, "soc_blocks", a + "_" + b);

export const follow = async (a, b, ownerUid) => {
  await setDoc(followRef(a, b), { followerChar: a, followeeChar: b, ownerUid, createdAt: serverTimestamp() });
  notify("follow", a, b);
};
export const unfollow = (a, b) => deleteDoc(followRef(a, b));
export const block = (a, b, ownerUid) =>
  setDoc(blockRef(a, b), { blockerChar: a, blockedChar: b, ownerUid, createdAt: serverTimestamp() });
export const unblock = (a, b) => deleteDoc(blockRef(a, b));

export const isFollowing = async (a, b) => (await getDoc(followRef(a, b))).exists();
export const isBlocked = async (a, b) => (await getDoc(blockRef(a, b))).exists();

const listOf = async (name, field, id, out) =>
  (await getDocs(query(collection(db, name), where(field, "==", id)))).docs.map((d) => d.data()[out]);

export const followingIds = (id) => listOf("soc_follows", "followerChar", id, "followeeChar");
export const blockedIds = async (id) => new Set(await listOf("soc_blocks", "blockerChar", id, "blockedChar"));

export const followerIds = (id) => listOf("soc_follows", "followeeChar", id, "followerChar");
export const blockerIds = (id) => listOf("soc_blocks", "blockedChar", id, "blockerChar");   // кто добавил этого персонажа в ЧС

// Числа «подписчиков» и «подписок»
export async function followCounts(id) {
  const count = async (field) =>
    (await getCountFromServer(query(collection(db, "soc_follows"), where(field, "==", id)))).data().count;
  const [followers, following] = await Promise.all([count("followeeChar"), count("followerChar")]);
  return { followers, following };
}
