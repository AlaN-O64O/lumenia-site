// Посты: чтение и запись в Firestore (коллекция soc_posts). Весь обмен с базой для постов только здесь.
import { db } from "../../js/core/firebase.js";
import {
  collection, doc, addDoc, getDoc, getDocs, deleteDoc,
  query, orderBy, limit, startAfter, serverTimestamp
} from "../../js/core/sdk/firestore.js";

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
export async function createPost({ char, ownerUid, text, images }) {
  const ref = await addDoc(col(), {
    charId: char.id,
    charName: char.name,          // снимок имени: покажем, если персонаж потом удалят
    ownerUid,
    text,
    images,
    isRepost: false,              // репосты появятся на этапе 3
    repostOf: "",
    likes: 0, dislikes: 0, comments: 0, reposts: 0,
    createdAt: serverTimestamp()
  });
  return toPost(await getDoc(ref));
}

export const deletePost = (id) => deleteDoc(doc(db, "soc_posts", id));
