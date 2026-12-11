// Комментарии к постам (коллекция soc_comments). Весь обмен с базой для комментариев только здесь.
// Ответы только на один уровень: parentId = id комментария верхнего уровня (у самого верхнего "").
// Счётчик comments в посте меняется в том же пакете, что и сам комментарий.
import { notify, notifyMentions } from "./notifs.js";
import { db } from "../../js/core/firebase.js";
import {
  collection, doc, getDocs, writeBatch,
  query, where, orderBy, limit, startAfter, increment, serverTimestamp
} from "../../js/core/sdk/firestore.js";

export const MAX_COMMENT = 1000;
export const COMMENTS_PAGE = 50;

const col = () => collection(db, "soc_comments");
const toComment = (d) => ({ id: d.id, ...d.data() });

// Комментарии поста по порядку (старые сверху). Ответ всегда новее своего комментария,
// поэтому «родитель» всегда загружается раньше ответа. Индекс: postId, createdAt (возр.).
export async function fetchComments(postId, after = null) {
  const parts = [where("postId", "==", postId), orderBy("createdAt", "asc")];
  if (after) parts.push(startAfter(after));
  parts.push(limit(COMMENTS_PAGE));
  const snap = await getDocs(query(col(), ...parts));
  return {
    comments: snap.docs.map(toComment),
    last: snap.docs.length ? snap.docs[snap.docs.length - 1] : null,
    done: snap.docs.length < COMMENTS_PAGE
  };
}

// Новый комментарий (или ответ, если указан parentId) от лица персонажа char.
// Возвращает комментарий для показа сразу (createdAt пока пустой: сервер поставит время сам).
export async function addComment({ post, char, ownerUid, text, parentId = "", replyToCharId = "" }) {
  const ref = doc(col());
  const data = {
    postId: post.id, postCharId: post.charId,
    charId: char.id, ownerUid,
    parentId, replyToCharId,
    text, createdAt: serverTimestamp()
  };
  const batch = writeBatch(db);
  batch.set(ref, data);
  batch.update(doc(db, "soc_posts", post.id), { comments: increment(1), act: ref.id });   // act: какой комментарий добавил +1
  await batch.commit();
  if (parentId) notify("reply", char.id, replyToCharId, post.id, text);
  if (!parentId || replyToCharId !== post.charId) notify("comment", char.id, post.charId, post.id, text);
  notifyMentions(text, char.id, post.id);
  return { id: ref.id, ...data, createdAt: null };
}

// Удалить комментарий. У комментария верхнего уровня вместе с ним удаляются все его ответы
// (как на основном сайте). Возвращает, сколько комментариев удалено всего.
export async function removeComment({ post, comment }) {
  const batch = writeBatch(db);
  batch.delete(doc(db, "soc_comments", comment.id));
  let n = 1;
  if (!comment.parentId) {
    const snap = await getDocs(query(col(), where("postId", "==", post.id), where("parentId", "==", comment.id)));
    if (snap.docs.length > 480) throw new Error("Слишком много ответов для одного удаления");
    snap.docs.forEach((d) => { batch.delete(d.ref); n++; });
  }
  batch.update(doc(db, "soc_posts", post.id), { comments: increment(-n), act: comment.id });   // act: какой комментарий удалён
  await batch.commit();
  return n;
}
