// Фон искажённой формы: огромный светящийся символ и осколки «битого зеркала». На компьютере осколки плавают
// и сдвигаются за курсором, на телефоне и при «уменьшить анимацию» — стоят (меньше осколков, без параллакса).
// Стили: css/versions/distorted.css (#dz-fx)
import { SYMBOL_INNER } from "./symbol.js";

export function mountDistorted() {
  if (document.getElementById("dz-fx")) return;

  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const r = (a, b) => (a + Math.random() * (b - a)).toFixed(1);

  const f = document.createElement("div");
  f.id = "dz-fx";

  // Символ на заднем плане (первым, чтобы осколки были поверх него)
  let h = `<div class="dz-sym"><div class="dz-glow"></div><svg viewBox="0 0 100 100" aria-hidden="true">${SYMBOL_INNER}</svg></div>`;

  const n = fine ? 16 : 6;
  for (let i = 0; i < n; i++) {
    const depth = i % 3;   // 0 — далёкие осколки, 2 — ближние (двигаются сильнее)
    h += `<i style="--x:${r(0, 96)}%;--y:${r(0, 92)}%;--s:${r(26, 90)}px;--r:${r(0, 360)}deg;--k:${[20, 45, 80][depth]};--d:${r(14, 26)}s;--dl:-${r(0, 20)}s"></i>`;
  }
  f.innerHTML = h;
  document.body.prepend(f);

  if (!fine || still) return;   // параллакс только на компьютере
  let raf = 0, mx = 0, my = 0;
  addEventListener("pointermove", (e) => {
    mx = e.clientX / innerWidth - 0.5;
    my = e.clientY / innerHeight - 0.5;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      f.style.setProperty("--mx", mx.toFixed(3));
      f.style.setProperty("--my", my.toFixed(3));
    });
  }, { passive: true });
}