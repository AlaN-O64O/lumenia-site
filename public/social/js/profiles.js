// Профили персонажей в соцсети (коллекция soc_profiles): своя аватарка и описание.
// Профили всех персонажей грузятся один раз за сессию (кеш 5 минут) и подмешиваются в список персонажей,
// поэтому новая аватарка видна везде: в меню, постах, комментариях. На основном сайте аватарка не меняется.
import { db } from "../../js/core/firebase.js";
import {
  collection, doc, getDocs, setDoc, query, where,
  getCountFromServer, getAggregateFromServer, sum, serverTimestamp
} from "../../js/core/sdk/firestore.js";
import { allCharacters } from "./characters.js";

export const MAX_BIO = 500;
const KEY = "soc_profiles_v1";
const TTL = 5 * 60 * 1000;
let map = {};                       // charId → { avatar, bio }
const subs = new Set();

// Кладём аватарку и описание в объекты персонажей. baseAvatar = аватарка с основного сайта.
function apply() {
  allCharacters().forEach((c) => {
    if (c.baseAvatar === undefined) c.baseAvatar = c.avatar;
    const p = map[c.id];
    c.avatar = (p && p.avatar) || c.baseAvatar;
    c.bio = (p && p.bio) || "";
  });
}

function persist() {
  try { sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), map })); } catch (e) {}
}

export async function loadProfiles(force = false) {
  let fresh = false;
  if (!force) {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (raw) {
        const c = JSON.parse(raw);
        if (Date.now() - c.t < TTL) { map = c.map; fresh = true; }
      }
    } catch (e) {}
  }
  if (!fresh) {
    const snap = await getDocs(collection(db, "soc_profiles"));
    map = {};
    snap.docs.forEach((d) => { const v = d.data(); map[d.id] = { avatar: v.avatar || "", bio: v.bio || "" }; });
    persist();
  }
  apply();
}

// Подписка: что-то в профилях поменялось (нужно перерисовать меню и страницу)
export function onProfilesChange(fn) { subs.add(fn); return () => subs.delete(fn); }

// Своя аватарка в соцсети (без аватарки основного сайта), "" если не задана
export const socAvatarOf = (c) => (c.baseAvatar !== undefined && c.avatar !== c.baseAvatar ? c.avatar : "");

export async function saveProfile({ char, ownerUid, avatar, bio }) {
  await setDoc(doc(db, "soc_profiles", char.id), { avatar, bio, ownerUid, updatedAt: serverTimestamp() });
  map[char.id] = { avatar, bio };
  persist();
  apply();
  subs.forEach((fn) => fn());
}

// Числа для шапки профиля. Считает сервер, читается мало (1 чтение на каждую тысячу записей).
// Лайки = сумма поля likes по существующим постам персонажа (удалённые посты не считаются).
export async function fetchStats(charId) {
  const posts = collection(db, "soc_posts");
  const [p, l] = await Promise.allSettled([
    getCountFromServer(query(posts, where("charId", "==", charId), where("isRepost", "==", false))),
    getAggregateFromServer(query(posts, where("charId", "==", charId)), { total: sum("likes") })
  ]);
  // Ошибку не прячем: в ней Firestore даёт ссылку на создание нужного индекса
  [p, l].forEach((r) => { if (r.status === "rejected") console.warn("Числа профиля:", r.reason); });
  return {
    posts: p.status === "fulfilled" ? p.value.data().count : null,
    likes: l.status === "fulfilled" ? l.value.data().total : null
  };
}
