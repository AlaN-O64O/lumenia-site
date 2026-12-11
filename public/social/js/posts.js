// Посты: чтение и запись в Firestore (коллекция soc_posts). Весь обмен с базой для постов только здесь.
import { db } from "../../js/core/firebase.js";
import {
  collection, doc, addDoc, getDoc, getDocs, deleteDoc, writeBatch, updateDoc,
  query, where, orderBy, limit, startAfter, increment, documentId, serverTimestamp
} from "../../js/core/sdk/firestore.js";
import { notifyMentions } from "./notifs.js";

export const editPost = (id, text, spoiler = false) =>
  updateDoc(doc(db, "soc_posts", id), { text, spoiler: !!spoiler, editedAt: serverTimestamp() });

export const PAGE = 20;          // сколько постов за один раз (бережём чтения Firestore)
export const MAX_TEXT = 2000;
export const MAX_IMAGES = 4;

const col = () => collection(db, "soc_posts");
const toPost = (d) => ({ id: d.id, ...d.data() });

// Страница ленты (новые сверху). after = «last» из прошлого ответа, чтобы взять следующие.
export async function fetchPage(after = null) {
  const parts = [orderBy("createdAt", "desc")];
  if (after) parts.push(startAfter(after));
  parts.push(limit(PAGE));
  const snap = await getDocs(query(col(), ...parts));
  return {
    posts: snap.docs.map(toPost),
    last: snap.docs.length ? snap.docs[snap.docs.length - 1] : null,
    done: snap.docs.length < PAGE
  };
}

// Новый пост от лица персонажа char. Возвращает созданный пост (с серверным временем).
export async function createPost({ char, ownerUid, text, images, spoiler = false }) {
  const ref = await addDoc(col(), {
    charId: char.id,
    charName: char.name,          // снимок имени: покажем, если персонаж потом удалят
    ownerUid,
    text,
    images,
    spoiler: !!spoiler,
    isRepost: false,              // обычный пост (репосты создаются отдельно, см. ui/repost-modal.js)
    repostOf: "",
    likes: 0, dislikes: 0, comments: 0, reposts: 0,
    createdAt: serverTimestamp()
  });
  notifyMentions(text, char.id, ref.id);
  return toPost(await getDoc(ref));
}

// Посты или репосты одного персонажа (для профиля). Нужен индекс: charId, isRepost, createdAt (убыв.).
export async function fetchProfilePosts(charId, isRepost, after = null) {
  const parts = [where("charId", "==", charId), where("isRepost", "==", isRepost), orderBy("createdAt", "desc")];
  if (after) parts.push(startAfter(after));
  parts.push(limit(PAGE));
  const snap = await getDocs(query(col(), ...parts));
  return {
    posts: snap.docs.map(toPost),
    last: snap.docs.length ? snap.docs[snap.docs.length - 1] : null,
    done: snap.docs.length < PAGE
  };
}

// Посты по списку id (для карточек оригиналов в репостах): Map(id → пост). Удалённых в карте нет.
export async function fetchByIds(ids) {
  const map = new Map();
  const uniq = [...new Set(ids)];
  for (let i = 0; i < uniq.length; i += 30) {
    const snap = await getDocs(query(col(), where(documentId(), "in", uniq.slice(i, i + 30))));
    snap.docs.forEach((d) => map.set(d.id, toPost(d)));
  }
  return map;
}

// Репост: новый пост с необязательным комментарием + reposts оригинала +1 (одним пакетом).
// Репост репоста считается репостом самого оригинала. target = оригинальный пост (или id в repostOf).
export async function createRepost({ char, ownerUid, post, text }) {
  const targetId = post.isRepost ? post.repostOf : post.id;
  const ref = doc(col());
  const data = {
    charId: char.id, charName: char.name, ownerUid,
    text, images: [],
    isRepost: true, repostOf: targetId,
    likes: 0, dislikes: 0, comments: 0, reposts: 0,
    createdAt: serverTimestamp()
  };
  const batch = writeBatch(db);
  batch.set(ref, data);
  batch.update(doc(db, "soc_posts", targetId), { reposts: increment(1), act: ref.id });   // act: какой репост добавил +1
  await batch.commit();
  notifyMentions(text, char.id, ref.id);
  return { id: ref.id, ...data, createdAt: null };
}

// Удалить пост. У репоста заодно уменьшаем счётчик оригинала; если оригинала уже нет
// (или счётчик не даёт), просто удаляем сам репост.
export async function deletePost(post) {
  const ref = doc(db, "soc_posts", post.id);
  if (post.isRepost && post.repostOf) {
    try {
      const batch = writeBatch(db);
      batch.delete(ref);
      batch.update(doc(db, "soc_posts", post.repostOf), { reposts: increment(-1), act: post.id });   // act: какой репост удалён
      await batch.commit();
      return;
    } catch (e) { /* оригинал удалён или счётчик уже 0: удаляем только репост */ }
  }
  await deleteDoc(ref);
}

// Лента «Подписки»: запрос «in» берёт не больше 30 id, поэтому идём кусками и склеиваем.
// after = время последнего показанного поста. Индекс: charId, createdAt (убыв.).
export async function fetchFollowingPage(ids, after = null) {
  const chunks = [];
  for (let i = 0; i < ids.length; i += 30) chunks.push(ids.slice(i, i + 30));
  const snaps = await Promise.all(chunks.map((part) => {
    const parts = [where("charId", "in", part), orderBy("createdAt", "desc")];
    if (after) parts.push(startAfter(after));
    return getDocs(query(col(), ...parts, limit(PAGE)));
  }));
  const all = snaps.flatMap((s) => s.docs.map(toPost))
    .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
  const posts = all.slice(0, PAGE);
  return {
    posts,
    last: posts.length ? posts[posts.length - 1].createdAt : null,
    done: all.length <= PAGE && snaps.every((s) => s.docs.length < PAGE)
  };
}
