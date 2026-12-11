// Реакции на посты: лайк / дизлайк (коллекция soc_reactions). Весь обмен с базой для реакций только здесь.
// Один персонаж = один голос на пост. Документ называется «postId_charId», поэтому дублей быть не может.
import { db } from "../../js/core/firebase.js";
import {
  collection, doc, getDocs, writeBatch,
  query, where, orderBy, limit, startAfter, increment, serverTimestamp
} from "../../js/core/sdk/firestore.js";

export const REACTORS_PAGE = 30;

export const reactionId = (postId, charId) => postId + "_" + charId;

// Как изменятся счётчики поста при переходе из prev в next ("like" | "dislike" | null).
// Например лайк → дизлайк: likes −1, dislikes +1.
export function deltas(prev, next) {
  const d = { likes: 0, dislikes: 0 };
  if (prev === "like") d.likes -= 1;
  if (prev === "dislike") d.dislikes -= 1;
  if (next === "like") d.likes += 1;
  if (next === "dislike") d.dislikes += 1;
  return d;
}

// Поставить / сменить / снять реакцию. Реакция и счётчики поста меняются одним пакетом (всё или ничего),
// поэтому накрутки при сбое не будет. Возвращает, на сколько изменились счётчики.
export async function setReaction({ post, char, ownerUid, prev, next }) {
  if (prev === next) return { likes: 0, dislikes: 0 };
  const ref = doc(db, "soc_reactions", reactionId(post.id, char.id));
  const batch = writeBatch(db);
  if (!next) {
    batch.delete(ref);
  } else if (!prev) {
    batch.set(ref, {
      postId: post.id, charId: char.id, ownerUid,
      postCharId: post.charId,        // чей это пост (нужно для уведомлений)
      type: next, createdAt: serverTimestamp()
    });
  } else {
    batch.update(ref, { type: next });  // меняем только тип, остальное остаётся
  }
  const d = deltas(prev, next);
  const upd = { act: ref.id };   // act: какая реакция двигает счётчик (правила сверяют сдвиг с ней)
  if (d.likes) upd.likes = increment(d.likes);
  if (d.dislikes) upd.dislikes = increment(d.dislikes);
  batch.update(doc(db, "soc_posts", post.id), upd);
  await batch.commit();
  return d;
}

// Что текущий персонаж уже поставил на этих постах: Map(postId → "like" | "dislike").
// Один запрос на страницу ленты (до 30 постов за раз). Читается только то, что реально поставлено.
export async function fetchMyReactions(charId, postIds) {
  const map = new Map();
  for (let i = 0; i < postIds.length; i += 30) {
    const chunk = postIds.slice(i, i + 30);
    const snap = await getDocs(query(
      collection(db, "soc_reactions"),
      where("charId", "==", charId),
      where("postId", "in", chunk)
    ));
    snap.docs.forEach((d) => map.set(d.data().postId, d.data().type));
  }
  return map;
}

// Кто лайкнул / дизлайкнул (новые сверху), постранично. Нужен индекс: postId, type, createdAt (убыв.).
export async function fetchReactors(postId, type, after = null) {
  const parts = [where("postId", "==", postId), where("type", "==", type), orderBy("createdAt", "desc")];
  if (after) parts.push(startAfter(after));
  parts.push(limit(REACTORS_PAGE));
  const snap = await getDocs(query(collection(db, "soc_reactions"), ...parts));
  return {
    items: snap.docs.map((d) => ({ charId: d.data().charId, createdAt: d.data().createdAt })),
    last: snap.docs.length ? snap.docs[snap.docs.length - 1] : null,
    done: snap.docs.length < REACTORS_PAGE
  };
}
