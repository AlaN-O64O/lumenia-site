import { initializeApp } from "./sdk/app.js";
import { getAuth } from "./sdk/auth.js";
import { getFirestore } from "./sdk/firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyAWZf2ZLwht2ObP2r2i1Pi3Vk93leLZF9k",
  authDomain: "lumenia-gods.firebaseapp.com",
  projectId: "lumenia-gods",
  storageBucket: "lumenia-gods.firebasestorage.app",
  messagingSenderId: "30678827038",
  appId: "1:30678827038:web:98318c4f91a1ec45762e0f"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Уведомление в Telegram (воркер проверяет токен входа и отправляет сообщение)
const TG_WORKER = "https://lumenia-tg.alimzangabbasov1.workers.dev/";
export async function tgPush(kind, id) {
  try {
    const token = await auth.currentUser.getIdToken();
    const r = await fetch(TG_WORKER, { method: "POST", body: JSON.stringify({ kind, id, token }) });
    const answer = await r.text();
    if (answer !== "ok") console.warn("Telegram:", r.status, answer);   // что ответил воркер
  } catch (e) { console.warn("Telegram:", e); }
}

// Действия админа через воркер (у него сервисный ключ): "deleteUser" (id = uid) и "cleanupGuests".
// Возвращает ответ воркера: "ok", "ok:<сколько удалено>" или текст ошибки.
export async function adminAction(kind, id = "") {
  const token = await auth.currentUser.getIdToken();
  const r = await fetch(TG_WORKER, { method: "POST", body: JSON.stringify({ kind, id, token }) });
  return r.text();
}

// Сообщение в поддержку (воркер перешлёт его боту → тебе в личку)
export async function sendSupport(text) {
  const token = await auth.currentUser.getIdToken();
  const r = await fetch(TG_WORKER, { method: "POST", body: JSON.stringify({ kind: "support", token, text }) });
  return (await r.text()) === "ok";
}