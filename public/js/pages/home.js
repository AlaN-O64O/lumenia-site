import { userReady } from "../core/header.js";
import { db, sendSupport } from "../core/firebase.js";
import { collection, query, where, limit, getDocs } from "../core/sdk/firestore.js";
import { $ } from "../lib/dom.js";

// ═══ Плывущие арты в кнопке «Боги» ═══
// Лёгкие превью от Cloudinary (маленькие, сжатые), список запоминается на 30 минут,
// анимация только transform (идёт на видеокарте) и ставится на паузу, когда кнопки не видно.
const thumb = (u) => u.includes("/upload/")
  ? u.replace("/upload/", "/upload/c_fill,g_north,w_140,h_188,f_auto,q_auto:eco/")
  : u;

async function covers() {
  try {
    const c = JSON.parse(sessionStorage.getItem("lum_covers") || "null");
    if (c && Date.now() - c.t < 30 * 60 * 1000) return c.list;
  } catch (e) {}
  const s = await getDocs(query(collection(db, "characters"), where("archived", "==", false), limit(24)));
  const list = s.docs.map((d) => {
    const g = d.data();
    return (g.arts || "").split(/\s+/).filter(Boolean)[0] || g.avatar || "";
  }).filter(Boolean).map(thumb);
  try { sessionStorage.setItem("lum_covers", JSON.stringify({ t: Date.now(), list })); } catch (e) {}
  return list;
}

async function godsFlow() {
  const box = $("godsFlow");
  let list;
  try { list = await covers(); } catch (e) { return; }   // не вышло — просто остаётся красивый градиент
  if (!list.length) return;
  list = list.sort(() => Math.random() - 0.5);
  while (list.length < 12) list = list.concat(list);     // мало Богов — повторяем
  list = list.slice(0, 12);

  [list.filter((_, i) => i % 2 === 0), list.filter((_, i) => i % 2 === 1)].forEach((part, i) => {
    const row = document.createElement("div");
    row.className = "hm-row" + (i ? " rev" : "");
    const track = document.createElement("div");
    track.className = "hm-track";
    for (const u of [...part, ...part]) {                // два круга подряд, чтобы лента шла без разрыва
      const img = document.createElement("img");
      img.src = u; img.alt = ""; img.width = 70; img.height = 94;
      img.loading = "lazy"; img.decoding = "async"; img.draggable = false;
      track.append(img);
    }
    row.append(track);
    box.append(row);
  });

  new IntersectionObserver(([e]) => box.classList.toggle("paused", !e.isIntersecting)).observe(box);
}
godsFlow();

// ═══ Поддержка: сообщение уходит боту → тебе в личку ═══
const me = await userReady;
const txt = $("supportText"), btn = $("supportSend"), st = $("supportStatus");

if (!me.user) {
  txt.disabled = true; btn.disabled = true;
  st.textContent = "Чтобы написать в поддержку, войди в аккаунт.";
}

btn.onclick = async () => {
  const text = txt.value.trim();
  if (text.length < 5) { st.textContent = "Напиши чуть подробнее."; return; }
  const last = Number(localStorage.getItem("lum_support_t") || 0);
  if (Date.now() - last < 60000) { st.textContent = "Подожди минуту перед следующим сообщением."; return; }
  btn.disabled = true; st.textContent = "Отправляю…";
  const ok = await sendSupport(text).catch(() => false);
  if (ok) {
    txt.value = "";
    localStorage.setItem("lum_support_t", String(Date.now()));
    st.textContent = "Отправлено, спасибо ✦";
  } else {
    st.textContent = "Не получилось отправить, попробуй позже.";
  }
  btn.disabled = false;
};