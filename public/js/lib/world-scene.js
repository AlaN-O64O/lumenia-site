// Мир как одна длинная картина: небо (theme.js) сверху, земля прямо под ним.
// Переход = всё это целиком едет вверх (камера опускается). Состояние — класс world-human на <html>.
// Стили: css/pages/world-scene.css. Время 1900 мс должно быть чуть больше 1.7s в CSS.
import { sleep } from "./dom.js";

const KEY = "lumenia_world";
const root = document.documentElement;
const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const r = (a, b) => (a + Math.random() * (b - a)).toFixed(2);

export const savedWorld = () => {
  try { return localStorage.getItem(KEY) === "human" ? "human" : "gods"; } catch (e) { return "gods"; }
};
export const saveWorld = (w) => { try { localStorage.setItem(KEY, w); } catch (e) {} };

// Силуэт города: высоты плавно гуляют, у высоких домов антенны, окна — сеткой
function cityRects({ minH, maxH, wMin, wMax, lit }) {
  let x = -10, ht = (minH + maxH) / 2, h = "";
  while (x < 1210) {
    const w = Math.floor(wMin + Math.random() * (wMax - wMin));
    ht = Math.min(maxH, Math.max(minH, ht + (Math.random() - 0.5) * (maxH - minH) * 0.9));
    const top = Math.floor(160 - ht);
    h += `<rect x="${x}" y="${top}" width="${w}" height="${Math.floor(ht) + 2}"/>`;
    if (ht > maxH * 0.75 && Math.random() < 0.5) h += `<rect x="${x + Math.floor(w / 2) - 1}" y="${top - 12}" width="2" height="12"/>`;
    if (lit) {
      for (let wx = x + 4; wx + 5 < x + w - 2; wx += 8) {
        for (let wy = top + 6; wy + 7 < 150; wy += 11) {
          if (Math.random() < 0.28) h += `<rect class="wl" x="${wx}" y="${wy}" width="3.5" height="5"/>`;
        }
      }
    }
    x += w + (Math.random() < 0.3 ? 0 : 2 + Math.floor(Math.random() * 3));
  }
  return h;
}

const DEFS =
  '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
  '<linearGradient id="wfHillB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--wf-hill-b1)"/><stop offset="1" style="stop-color:var(--wf-hill-b2)"/></linearGradient>' +
  '<linearGradient id="wfHillF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--wf-hill-f1)"/><stop offset="1" style="stop-color:var(--wf-hill-f2)"/></linearGradient>' +
  '</defs></svg>';

const HILL_B = "M0 110C220 40 460 46 680 96S1040 150 1200 80";
const HILL_F = "M0 150C260 96 520 100 780 146S1070 170 1200 124";

export function mountWorldScene() {
  if (document.getElementById("worldFx")) return;

  const fx = document.createElement("div");
  fx.id = "worldFx";
  fx.setAttribute("aria-hidden", "true");
  let motes = "";
  for (let i = 0; i < 12; i++) motes += `<b style="--x:${r(2, 98)}%;--s:${r(2, 4)}px;--dx:${r(-40, 40)}px;--d:${r(8, 15)}s;--dl:-${r(0, 14)}s"></b>`;
  fx.innerHTML =
    DEFS +
    '<div class="wf-feather"></div>' +
    '<div class="wf-clouds"><i></i><i></i></div>' +
    '<svg class="wf-city wf-city-far" viewBox="0 0 1200 160">' + cityRects({ minH: 22, maxH: 70, wMin: 20, wMax: 46, lit: false }) + '</svg>' +
    '<svg class="wf-city wf-city-near" viewBox="0 0 1200 160">' + cityRects({ minH: 34, maxH: 112, wMin: 18, wMax: 40, lit: true }) + '</svg>' +
    '<svg class="wf-hill wf-hill-b" viewBox="0 0 1200 200" preserveAspectRatio="none"><path fill="url(#wfHillB)" d="' + HILL_B + 'V200H0Z"/><path class="wf-rim" d="' + HILL_B + '"/></svg>' +
    '<svg class="wf-hill wf-hill-f" viewBox="0 0 1200 200" preserveAspectRatio="none"><path fill="url(#wfHillF)" d="' + HILL_F + 'V200H0Z"/><path class="wf-rim" d="' + HILL_F + '"/></svg>' +
    '<div class="wf-motes">' + motes + '</div>';
  document.body.prepend(fx);

  // лёгкие полосы ветра: только для ощущения скорости во время перехода
  const st = document.createElement("div");
  st.id = "wfStreaks";
  st.setAttribute("aria-hidden", "true");
  let s = "";
  for (let i = 0; i < 10; i++) s += `<i style="--x:${r(2, 98)}%;--h:${r(14, 30)}vh;--d:${r(0.6, 1)}s;--dl:${r(0, 0.5)}s"></i>`;
  st.innerHTML = s;
  fx.after(st);
}

// Перейти в мир w ("gods" | "human"). animate — показать переход.
export async function setWorld(w, { animate = false } = {}) {
  const human = w === "human";
  mountWorldScene();
  if (!animate || reduce()) { root.classList.toggle("world-human", human); return; }
  void document.getElementById("worldFx").offsetWidth;      // фиксируем стартовое положение
  root.classList.remove("wf-down", "wf-up");
  root.classList.add("wf-moving", human ? "wf-down" : "wf-up");
  void root.offsetWidth;
  root.classList.toggle("world-human", human);
  await sleep(1900);
  root.classList.remove("wf-moving", "wf-down", "wf-up");
}

// Со страницы бога: содержимое уходит, фон едет, потом открывается ссылка.
// content — что увести (его дети улетают, как карточки в списке); onHidden — вызвать, когда содержимое уже скрылось.
// Новая страница узнаёт из sessionStorage, что пришли переходом, и проигрывает появление (playWorldArrival).
const ARRIVE = "lumenia_world_arrive";
export async function goWorld(w, href, { content = null, onHidden = null } = {}) {
  const down = w === "human";
  saveWorld(w);
  try { sessionStorage.setItem(ARRIVE, down ? "drop" : "rise"); } catch (e) {}
  const still = reduce();
  if (content) content.classList.add(down ? "w-out-down" : "w-out-up");
  const bg = setWorld(w, { animate: true });
  await sleep(still ? 0 : 450);
  if (onHidden) onHidden();
  await bg;
  // «Назад» в браузере может вернуть эту страницу из памяти уже с уехавшим содержимым — тогда просто перезагрузим
  window.addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); }, { once: true });
  location.href = href;
}

// На новой странице: если пришли переходом — содержимое появляется (сверху падает в людской мир, снизу всплывает в божественный)
export function playWorldArrival(el) {
  let how = "";
  try { how = sessionStorage.getItem(ARRIVE) || ""; sessionStorage.removeItem(ARRIVE); } catch (e) {}
  if (!how || reduce()) return;
  el.classList.add(how === "drop" ? "w-in-drop" : "w-in-rise");
  el.addEventListener("animationend", () => el.classList.remove("w-in-drop", "w-in-rise"), { once: true });
}