// Фон «земли» и переход небеса ↔ земля. Состояние мира — класс world-human на <html>.
// Стили: css/pages/world-scene.css. Длительность 1750 мс должна совпадать с 1.6s в CSS.
import { sleep } from "./dom.js";

const KEY = "lumenia_world";
const root = document.documentElement;
const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const r = (a, b) => (a + Math.random() * (b - a)).toFixed(2);

export const savedWorld = () => {
  try { return localStorage.getItem(KEY) === "human" ? "human" : "gods"; } catch (e) { return "gods"; }
};
export const saveWorld = (w) => { try { localStorage.setItem(KEY, w); } catch (e) {} };

function cityHtml() {
  let x = 0, h = "";
  while (x < 1200) {
    const w = 28 + ((Math.random() * 44) | 0), ht = 40 + ((Math.random() * 100) | 0);
    h += `<rect x="${x}" y="${160 - ht}" width="${w}" height="${ht}"/>`;
    const cols = Math.max(1, (w / 12) | 0);
    for (let cx = 0; cx < cols; cx++) {
      for (let wy = 0; wy < 3; wy++) {
        if (wy * 16 + 14 < ht && Math.random() < 0.22) {
          h += `<rect class="wl" x="${x + 5 + cx * 11}" y="${160 - ht + 8 + wy * 16}" width="4" height="6"/>`;
        }
      }
    }
    x += w + 3;
  }
  return h;
}

export function mountWorldScene() {
  if (document.getElementById("worldFx")) return;

  const fx = document.createElement("div");
  fx.id = "worldFx";
  fx.setAttribute("aria-hidden", "true");
  let motes = "", dust = "";
  for (let i = 0; i < 14; i++) motes += `<b style="--x:${r(2, 98)}%;--s:${r(2, 5)}px;--dx:${r(-40, 40)}px;--d:${r(7, 14)}s;--dl:-${r(0, 12)}s"></b>`;
  for (let i = 0; i < 5; i++) dust += `<i style="--x:${r(0, 85)}%;--dl:${r(0, 0.25)}s"></i>`;
  fx.innerHTML =
    '<div class="wf-clouds"><i></i><i></i><i></i></div>' +
    '<svg class="wf-city" viewBox="0 0 1200 160" preserveAspectRatio="xMidYMax slice">' + cityHtml() + '</svg>' +
    '<svg class="wf-hill wf-hill-b" viewBox="0 0 1200 200" preserveAspectRatio="none"><path d="M0 120C200 40 420 40 640 100S1020 150 1200 70V200H0Z"/></svg>' +
    '<svg class="wf-hill wf-hill-f" viewBox="0 0 1200 200" preserveAspectRatio="none"><path d="M0 150C260 90 520 90 760 140S1060 170 1200 120V200H0Z"/></svg>' +
    '<div class="wf-motes">' + motes + '</div>' +
    '<div class="wf-dust">' + dust + '</div>';
  document.body.prepend(fx);

  // полосы ветра: мелькают во время перехода
  const st = document.createElement("div");
  st.id = "wfStreaks";
  st.setAttribute("aria-hidden", "true");
  let s = "";
  for (let i = 0; i < 16; i++) s += `<i style="--x:${r(2, 98)}%;--h:${r(16, 38)}vh;--d:${r(0.55, 0.95)}s;--dl:${r(0, 0.5)}s"></i>`;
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
  await sleep(1750);
  root.classList.remove("wf-moving", "wf-down", "wf-up");
}

// Со страницы бога: сыграть переход, потом открыть ссылку
export async function goWorld(w, href) {
  saveWorld(w);
  await setWorld(w, { animate: true });
  location.href = href;
}