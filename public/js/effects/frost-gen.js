// ══════════════════════════════════════════════════════════════════════
// ❄ ГЕНЕРАТОР ЗИМНИХ УЗОРОВ (для зимнего оформления, см. js/core/season.js)
// Ничего не рисует сам: только возвращает SVG-разметку из собственных чисел (без пользовательских данных).
//   • rng(seed)      — «случайность с зерном»: одно и то же зерно всегда даёт одну и ту же последовательность.
//                      Так у каждой анкеты свой, но постоянный узор.
//   • frostCorner()  — морозный узор, растущий из левого верхнего угла (другие углы — отражением в CSS)
//   • crystal()      — шестилучевая снежинка-кристалл
//   • toURI()        — превратить SVG в картинку для CSS (url("data:..."))
// ══════════════════════════════════════════════════════════════════════

// строка → число-зерно
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
// генератор mulberry32: даёт числа 0…1
export function rng(seed) {
  let a = (typeof seed === "string" ? hash(seed) : seed) >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n1 = (v) => Math.round(v * 10) / 10;

// Морозный узор: ветвистые кристаллы (ветки отходят под 60°, как у настоящего инея) + мягкая белая дымка в углу.
// R — генератор rng, reach — длина главных веток (в единицах рамки 200×200), stems — сколько веток из угла.
// px — толщина главных линий в настоящих пикселях (для больших узоров, чтобы при увеличении не толстели);
// без px толщина растёт вместе с картинкой. fine — ещё один, самый мелкий уровень веточек (изморозь гуще).
export function frostCorner(R, { reach = 120, stems = 4, haze = 0.45, color = "#f4faff", glow = true, px = 0, fine = false } = {}) {
  const depth = fine ? 3 : 2;
  const segs = [[], [], [], []];
  function branch(x, y, ang, len, d) {
    const steps = [5, 3, 2, 2][d];
    let cx = x, cy = y, a = ang, p = `M${n1(x)} ${n1(y)}`;
    for (let i = 1; i <= steps; i++) {
      a += (R() - 0.5) * 0.2;
      const nx = cx + Math.cos(a) * len / steps, ny = cy + Math.sin(a) * len / steps;
      p += `L${n1(nx)} ${n1(ny)}`;
      if (d < depth && i < steps) {
        const sl = len * (0.42 - Math.min(d, 2) * 0.1) * (1 - i / (steps + 2)) * (0.75 + R() * 0.5);
        if (R() < 0.92) branch(nx, ny, a - Math.PI / 3, sl, d + 1);
        if (R() < 0.92) branch(nx, ny, a + Math.PI / 3, sl * (0.7 + R() * 0.4), d + 1);
      }
      cx = nx; cy = ny;
    }
    segs[d].push(p);
  }
  // главные ветки веером от угла (0 — вдоль верхнего края, π/2 — вдоль левого)
  for (let i = 0; i < stems; i++) {
    const a = 0.08 + (i + R() * 0.6) * (1.42 / stems);
    branch(3, 3, a, reach * (0.75 + R() * 0.35), 0);
  }
  // пара коротких «ростков» вдоль краёв
  branch(reach * (0.25 + R() * 0.2), 3, 0.35 + R() * 0.3, reach * 0.35, 1);
  branch(3, reach * (0.25 + R() * 0.2), 1.0 + R() * 0.3, reach * 0.35, 1);

  const W = px ? [px, px * 0.7, px * 0.5, px * 0.35] : [2.4, 1.6, 1.1, 0.8], O = [0.8, 0.62, 0.45, 0.35];
  const ns = px ? ' vector-effect="non-scaling-stroke"' : "";
  let g = "";
  segs.forEach((s, d) => {
    if (!s.length) return;
    const dd = s.join("");
    if (glow) g += `<path d="${dd}" stroke-width="${W[d] * 2.8}" stroke-opacity="${n1(O[d] * 0.2)}"${ns}/>`;
    g += `<path d="${dd}" stroke-width="${W[d]}" stroke-opacity="${O[d]}"${ns}/>`;
  });
  const id = "h" + Math.floor(R() * 1e9).toString(36);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" aria-hidden="true">` +
    `<defs><radialGradient id="${id}" cx="0" cy="0" r="1"><stop offset="0" stop-color="#f2f9ff" stop-opacity="${haze}"/>` +
    `<stop offset=".55" stop-color="#dcedff" stop-opacity="${n1(haze * 0.25)}"/><stop offset="1" stop-color="#dcedff" stop-opacity="0"/>` +
    `</radialGradient></defs><rect width="200" height="200" fill="url(#${id})"/>` +
    `<g fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">${g}</g></svg>`;
}

// Снежинка-кристалл: 6 одинаковых лучей, у каждого свои веточки (зависят от R).
export function crystal(R, { color = "#eaf6ff", stroke = 2.2 } = {}) {
  const twigs = [];
  const count = 2 + Math.floor(R() * 3);
  for (let i = 0; i < count; i++) {
    const at = 18 + (i + R() * 0.5) * (62 / count);         // где на луче (от центра)
    const len = (8 + R() * 16) * (1 - at / 120);
    const ang = Math.PI / 3 * (0.8 + R() * 0.5);
    const dx = Math.sin(ang) * len, dy = Math.cos(ang) * len;
    twigs.push(`M0 ${-at}l${n1(-dx)} ${n1(-dy)}M0 ${-at}l${n1(dx)} ${n1(-dy)}`);
  }
  const tip = R() < 0.5 ? `M-5 -80 0 -88 5 -80` : `M0 -88m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0`;
  const arm = `<path d="M0 0V-86${twigs.join("")}${tip}"/>`;
  let arms = "";
  for (let k = 0; k < 6; k++) arms += `<g transform="rotate(${k * 60})">${arm}</g>`;
  const hex = R() < 0.6 ? `<path d="M0 -12 10.4 -6 10.4 6 0 12 -10.4 6 -10.4 -6Z" fill="${color}" fill-opacity=".35"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -100 200 200" aria-hidden="true">` +
    `<g fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${arms}</g>${hex}</svg>`;
}

export const toURI = (svg) =>
  `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/#/g, "%23").replace(/</g, "%3C").replace(/>/g, "%3E")}")`;

// SVG → готовая картинка <img>. Браузер рисует картинку один раз и запоминает,
// а «живой» SVG внутри страницы пересчитывает постоянно (на сотнях карточек это тормозит)
export const svgImg = (svg, cls = "") =>
  `<img alt="" draggable="false" decoding="async"${cls ? ` class="${cls}"` : ""} src="data:image/svg+xml,${encodeURIComponent(svg)}">`;

// Изморозь (мелкие ледяные крупинки) — рисуется один раз на холсте и дальше используется как обычная картинка.
// Раньше это был SVG-«шум» (feTurbulence), который браузер заново вычислял при каждой отрисовке.
let rimeCache = "";
export function rimeURL() {
  if (rimeCache) return rimeCache;
  const n = 160, c = document.createElement("canvas");
  c.width = c.height = n;
  const x = c.getContext("2d"), im = x.createImageData(n, n), R = rng("lumenia-rime");
  const coarse = [];                                   // крупные пятна, чтобы крупинки лежали «кучками», как настоящий иней
  for (let i = 0; i < 400; i++) coarse.push(R());
  for (let y = 0; y < n; y++) for (let k = 0; k < n; k++) {
    const v = R() * 0.7 + coarse[((y >> 3) % 20) * 20 + ((k >> 3) % 20)] * 0.3;
    const o = (y * n + k) * 4;
    im.data[o] = 237; im.data[o + 1] = 247; im.data[o + 2] = 255;
    im.data[o + 3] = Math.max(0, Math.min(1, (v - 0.74) * 3.6)) * 255;
  }
  x.putImageData(im, 0, 0);
  return (rimeCache = `url(${c.toDataURL()})`);
}

// SVG → картинка из точек (растр). Сотни линий узора браузер рисует один раз здесь, на холсте,
// а дальше показывает готовые точки: телефону при прокрутке это почти ничего не стоит.
// Одинаковые узоры одного размера рисуются только один раз (кэш).
const bmpCache = new Map();
function toBitmap(svg, w, h) {
  const key = w + "x" + h + svg;
  if (bmpCache.has(key)) return bmpCache.get(key);
  const p = new Promise((done) => {
    const src = new Image();
    src.onload = () => {
      const d = Math.min(window.devicePixelRatio || 1, 2);
      const c = document.createElement("canvas");
      c.width = Math.ceil(w * d); c.height = Math.ceil(h * d);
      c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
      c.toBlob((b) => done(b ? URL.createObjectURL(b) : src.src));
    };
    src.onerror = () => done("");
    src.src = "data:image/svg+xml," + encodeURIComponent(svg);
  });
  bmpCache.set(key, p);
  return p;
}
export function bitmapImg(svg, w, h) {
  const img = new Image(Math.round(w), Math.round(h));
  img.alt = ""; img.draggable = false; img.decoding = "async";
  toBitmap(svg, w, h).then((u) => { if (u) img.src = u; });
  return img;
}
