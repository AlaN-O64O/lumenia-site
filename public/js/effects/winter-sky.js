// ══════════════════════════════════════════════════════════════════════
// ❄ ЗИМНИЙ ФОН основного сайта. Подключает js/core/season.js (не в Цвиторе).
//   • северное сияние — внутрь неба #sky (его строит theme.js); видно только ночью
//   • иней в двух углах экрана — слой #frostEdge, как на замёрзшем окне
// Вид — css/seasons/winter.css (раздел «Небо»).
// ══════════════════════════════════════════════════════════════════════
import { rng, frostCorner, svgImg } from "./frost-gen.js";

function aurora() {
  const sky = document.getElementById("sky");
  if (!sky || sky.querySelector(".aurora")) return !!sky;
  const a = document.createElement("div");
  a.className = "aurora";
  a.innerHTML = '<i class="a1"></i><i class="a2"></i><i class="a3"></i>';
  const moon = sky.querySelector(".stars");
  if (moon) moon.after(a); else sky.append(a);
  return true;
}

function frostEdge() {
  if (document.getElementById("frostEdge")) return;
  const R = rng("lumenia-window");
  const box = document.createElement("div");
  box.id = "frostEdge";
  box.setAttribute("aria-hidden", "true");
  let h = "";
  // только два угла, и узоры у них разные (не на весь экран, чтобы не мешать)
  h += `<div class="fe-c fe-tl">${svgImg(frostCorner(R, { reach: 170, stems: 4, haze: 0.35, px: 0.9 }))}</div>`;
  h += `<div class="fe-c fe-br">${svgImg(frostCorner(R, { reach: 140, stems: 3, haze: 0.3, px: 0.9 }))}</div>`;
  box.innerHTML = h;
  document.body.append(box);
}

let done = false;
function init() {
  if (done || !document.body) return;
  if (!aurora()) return;            // неба ещё нет — подождём
  frostEdge();
  done = true;
}
init();
document.addEventListener("DOMContentLoaded", init);
window.addEventListener("load", init);
