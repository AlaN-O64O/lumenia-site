// Список персонажей (не архивных). Грузится один раз и кешируется на 5 минут в sessionStorage,
// чтобы не тратить чтения Firestore (лимит Spark: 50 000 в день).
// Правила сайта: не-админ может читать только archived == false, поэтому запрос прямо это и говорит.
import { db } from "../../js/core/firebase.js";
import { collection, query, where, getDocs } from "../../js/core/sdk/firestore.js";

const KEY = "soc_chars_v1";
const TTL = 5 * 60 * 1000;
let list = [];

export async function loadCharacters(force = false) {
  if (!force) {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (raw) {
        const c = JSON.parse(raw);
        if (Date.now() - c.t < TTL) { list = c.items; return list; }
      }
    } catch (e) {}
  }
  const snap = await getDocs(query(collection(db, "characters"), where("archived", "==", false)));
  list = snap.docs
    .map((d) => {
      const v = d.data();
      return {
        id: d.id,
        name: v.name || "Без имени",
        title: v.title || "",
        avatar: v.avatar || "",
        ownerUids: Array.isArray(v.ownerUids) ? v.ownerUids : []
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  try { sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), items: list })); } catch (e) {}
  return list;
}

export const allCharacters = () => list;
export const charById = (id) => list.find((c) => c.id === id) || null;
export const myCharacters = (uid) => list.filter((c) => c.ownerUids.includes(uid));
