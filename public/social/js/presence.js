// Статус «в сети»: пока вкладка открыта, аккаунт раз в 3 минуты отмечается в soc_presence/{uid}.
// «В сети» = отмечался меньше 6 минут назад. Статус общий для всех персонажей аккаунта.
import { db } from "../../js/core/firebase.js";
import { collection, doc, setDoc, onSnapshot, serverTimestamp } from "../../js/core/sdk/firestore.js";

const BEAT = 3 * 60 * 1000;
const ONLINE = 6 * 60 * 1000;
const seen = new Map();          // uid → когда отмечался (мс)
const tracked = new Set();       // элементы, которые нужно обновлять (точки, подписи)

function refresh() {
  tracked.forEach((t) => {
    if (!t.node.isConnected) { if (++t.miss > 2) tracked.delete(t); return; }
    t.miss = 0;
    t.fn(t.node);
  });
}

// Подписать элемент на обновления статуса: fn(node) вызывается сразу и при каждой смене
export function track(node, fn) {
  tracked.add({ node, fn, miss: 0 });
  fn(node);
}

export const lastSeen = (char) => Math.max(0, ...(char?.ownerUids || []).map((u) => seen.get(u) || 0));
export const isOnline = (char) => Date.now() - lastSeen(char) < ONLINE;

export function statusText(char) {
  const t = lastSeen(char);
  if (!t) return "не в сети";
  if (Date.now() - t < ONLINE) return "в сети";
  const d = new Date(t);
  const hm = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  if (t >= midnight.getTime()) return "был(а) в сети в " + hm;
  if (t >= midnight.getTime() - 86400000) return "был(а) в сети вчера в " + hm;
  return "был(а) в сети " + d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) + " в " + hm;
}

export function startPresence(uid) {
  let last = 0;
  const beat = () => {
    if (document.visibilityState !== "visible" || Date.now() - last < 60000) return;
    last = Date.now();
    setDoc(doc(db, "soc_presence", uid), { uid, lastSeen: serverTimestamp() }).catch((e) => console.warn("Статус:", e));
  };
  beat();
  setInterval(beat, BEAT);
  document.addEventListener("visibilitychange", beat);
  onSnapshot(collection(db, "soc_presence"), (s) => {
    s.docChanges().forEach((c) => {
      if (c.type === "removed") { seen.delete(c.doc.id); return; }
      const t = c.doc.data({ serverTimestamps: "estimate" }).lastSeen?.toMillis();
      if (t) seen.set(c.doc.id, t);
    });
    refresh();
  }, (e) => console.warn("Статус:", e));
  setInterval(refresh, 30000);
}