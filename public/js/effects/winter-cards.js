// ══════════════════════════════════════════════════════════════════════
// ❄ ЗИМНИЕ КАРТОЧКИ ПЕРСОНАЖЕЙ (список богов). Подключается только зимой (js/core/season.js).
// winterize(el, id, kind) — превращает карточку (kind "card") или строку списка (kind "row") в ледяную:
//   • у каждой анкеты свой характер, он зависит от id: сколько снега (от «нет» до «много»), где комки, сосульки,
//     сколько инея и в каких углах, есть ли трещинки во льду. Одна анкета всегда выглядит одинаково.
//   • сугроб рисуется под настоящую ширину в пикселях — ничего не растягивается (на телефоне тоже)
//   • включили версию — снег сдувает (комочки разлетаются), лёд тает; вернули обычную — снег нападывает обратно
// Вид — css/seasons/winter.css (раздел «Ледяные карточки»). Узоры — ./frost-gen.js.
// ══════════════════════════════════════════════════════════════════════
import { rng, frostCorner, bitmapImg, rimeURL } from "./frost-gen.js";

// изморозь рисуется один раз на весь сайт
document.documentElement.style.setProperty("--rime", rimeURL());

const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let uid = 0;   // для уникальных id градиентов внутри SVG

// Сколько снега: up — высота над краем, under — заходит внутрь карточки, ice — длина сосулек, lumps — комков на 100px
const SNOW = [
  null,
  { up: 6, under: 3, ice: [0, 2, 7], lumps: 1.1, drips: [0, 1] },     // немного
  { up: 11, under: 6, ice: [1, 3, 12], lumps: 1.6, drips: [1, 3] },   // средне
  { up: 17, under: 9, ice: [2, 5, 17], lumps: 2.0, drips: [2, 4] }    // много
];

const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const f1 = (v) => Math.round(v * 10) / 10;

// Ломаная по точкам → гладкая кривая (Катмулл-Ром → кривые Безье)
function smoothPath(pts, move = true) {
  let d = move ? `M${f1(pts[0][0])} ${f1(pts[0][1])}` : `L${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ` +
         `${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d;
}

// ───── Сугроб ─────
// w — ширина карточки, radius — скругление её углов, k — масштаб (у низких строк списка снега меньше).
// Возвращает { svg, top, left, height } для элемента .wn-snow
function drift(seed, level, w, radius, k = 1) {
  const R = rng(seed + ":snow");
  const S = SNOW[level];
  const L = { up: S.up * k, under: S.under * k, ice: [S.ice[0], S.ice[1], Math.max(4, S.ice[2] * k)], lumps: S.lumps, drips: S.drips };
  const pad = 5;                                  // снег чуть свешивается за боковые края
  const W = w + pad * 2;
  const y0 = L.up + 7;                            // где в элементе проходит верхний край карточки
  const H = y0 + L.under + L.ice[2] + 6;

  const skew = (R() - 0.5) * 1.4;                 // ветер намёл больше к одному краю
  const hang = R() < 0.35 ? (R() < 0.5 ? -1 : 1) : 0;   // свисает ли снег с какого-то угла
  const lumps = [];
  const nl = Math.max(2, Math.round(W / 100 * L.lumps * (0.8 + R() * 0.5)));
  for (let i = 0; i < nl; i++) {
    lumps.push({ c: (i + 0.15 + R() * 0.7) / nl * W, wd: 14 + R() * 30, h: L.up * (0.25 + R() * 0.55) });
  }
  const drips = [];
  const nd = L.drips[0] + Math.floor(R() * (L.drips[1] - L.drips[0] + 1));
  for (let i = 0; i < nd; i++) drips.push({ c: radius + R() * (W - radius * 2), len: 2 + R() * L.under * 0.8, wd: 2.5 + R() * 3 });

  const edge = (x) => {                           // где край карточки (с учётом скругления углов)
    const cx = x - pad;
    const d = Math.min(cx, w - cx);
    if (d <= 0) return radius;
    if (d >= radius) return 0;
    return radius - Math.sqrt(radius * radius - (radius - d) * (radius - d));
  };
  const endFade = (x) => {                        // к краям снег сходит на нет, а со «свисающей» стороны держится дольше
    const left = smooth(0, radius * (hang === -1 ? 0.45 : 0.95) + 6, x);
    const right = smooth(0, radius * (hang === 1 ? 0.45 : 0.95) + 6, W - x);
    return Math.min(left, right);
  };
  const thick = (x) => {
    let t = L.up * 0.42 * (1 + skew * (x / W - 0.5));
    for (const l of lumps) t += l.h * Math.exp(-(((x - l.c) / l.wd) ** 2));
    return Math.max(1.5, t);
  };

  const top = [], bot = [];
  const step = 4;
  for (let x = 0; x <= W + 0.01; x += step) {
    const e = y0 + edge(x), k = endFade(x);
    top.push([x, e - thick(x) * k]);
    let b = L.under * (0.75 + 0.25 * Math.sin(x / 17 + R() * 0.3));
    for (const d of drips) b += d.len * Math.exp(-(((x - d.c) / d.wd) ** 2));
    bot.push([x, e + b * Math.max(k, 0.15) + (1 - k) * (hang ? 2 : 0)]);
  }
  bot.reverse();

  const id = "wns" + (++uid);
  let ice = "";
  const ni = L.ice[0] + Math.floor(R() * (L.ice[1] - L.ice[0] + 1));
  for (let i = 0; i < ni; i++) {
    const x = radius + 4 + R() * (W - radius * 2 - 8);
    const b = bot[bot.length - 1 - Math.round(x / step)][1] - 1;
    const len = 3 + R() * (L.ice[2] - 3), wd = 2.5 + R() * 3;
    ice += `<path d="M${f1(x - wd)} ${f1(b)}Q${f1(x - wd * 0.4)} ${f1(b + len * 0.55)} ${f1(x)} ${f1(b + len)}` +
           `Q${f1(x + wd * 0.4)} ${f1(b + len * 0.55)} ${f1(x + wd)} ${f1(b)}Z"/>`;
  }
  let sparks = "";
  for (let i = 0; i < 3 + level * 2; i++) {
    const x = 10 + R() * (W - 20), t = top[Math.round(x / step)][1];
    sparks += `<circle cx="${f1(x)}" cy="${f1(t + 1.5 + R() * 3)}" r="${f1(0.7 + R() * 0.7)}" fill-opacity="${f1(0.35 + R() * 0.65)}"/>`;
  }

  const outline = smoothPath(top) + smoothPath(bot, false) + "Z";
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>` +
    // тень под снегом — нарисована прямо в картинке (раньше CSS-фильтр пересчитывался при каждой отрисовке)
    `<filter id="${id}b" x="-5%" y="-30%" width="110%" height="170%"><feGaussianBlur stdDeviation="2.2"/></filter>` +
    `<linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="${H}" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="#ffffff"/><stop offset="${f1((y0 - 2) / H)}" stop-color="#f3f8fe"/>` +
    `<stop offset="${f1(Math.min(0.98, (y0 + L.under) / H))}" stop-color="#c3d8ef"/></linearGradient>` +
    `<linearGradient id="${id}i" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eaf6ff" stop-opacity=".95"/>` +
    `<stop offset="1" stop-color="#9fcaf4" stop-opacity=".15"/></linearGradient></defs>` +
    `<path d="${outline}" fill="#14305f" fill-opacity=".34" transform="translate(0 3)" filter="url(#${id}b)"/>` +
    `<g class="wn-icicles" fill="url(#${id}i)" stroke="#ffffff" stroke-opacity=".5" stroke-width=".6">${ice}</g>` +
    `<path d="${outline}" fill="url(#${id}s)" stroke="#7aa0d2" stroke-opacity=".4" stroke-width=".8"/>` +
    `<path d="${smoothPath(top)}" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/>` +
    `<g fill="#ffffff">${sparks}</g></svg>`;
  return { svg, top: y0, left: pad, height: H };
}

// ───── Лёд: морозные узоры в углах, трещинки ─────
const CORNERS = ["tl", "tr", "bl", "br"];
// Строки списка на телефоне берут иней из 8 общих заготовок: одинаковые узоры рисуются один раз,
// а строки всё равно разные (у каждой свой набор углов, заготовок и размеров).
const ROW_SIZES = [40, 48, 56];
let rowKinds = null;
function rowFrost(i) {
  if (!rowKinds) {
    const R = rng("lumenia-row-frost");
    rowKinds = [];
    for (let k = 0; k < 8; k++) rowKinds.push(frostCorner(R, { reach: 130 + R() * 50, stems: 3 + Math.floor(R() * 3), haze: 0.3, px: 0.8, fine: k % 2 === 1 }));
  }
  return rowKinds[i % rowKinds.length];
}

// frost() отдаёт разметку с пустыми местами data-b и список картинок для них (их дорисует fill())
function frost(seed, ice, kind) {
  const R = rng(seed + ":ice");
  const pics = [];
  const row = kind === "row";
  // сколько углов замёрзло: чем сильнее лёд, тем больше; верхние — чаще
  const order = R() < 0.5 ? ["tl", "tr", "br", "bl"] : ["tr", "tl", "bl", "br"];
  const count = row ? Math.min(2, ice) : Math.min(4, ice + (R() < 0.4 ? 1 : 0));
  let h = "";
  for (const c of order.slice(0, count)) {
    let size, svg;
    if (row) {
      size = ROW_SIZES[Math.floor(R() * 3)];
      svg = rowFrost(Math.floor(R() * 8));
    } else {
      size = Math.round((70 + ice * 22) * (0.8 + R() * 0.45));
      svg = frostCorner(R, { reach: 130 + R() * 50, stems: 3 + Math.floor(R() * 3) + (ice > 2 ? 1 : 0), haze: 0.25 + ice * 0.12, px: 1, fine: ice > 1 });
    }
    pics.push([svg, size, size]);
    h += `<div class="wn-fc wn-${c}" style="width:${size}px;height:${size}px" data-b="${pics.length - 1}"></div>`;
  }
  // трещинки во льду — у самых замёрзших
  if (!row && ice >= 2 && R() < (ice === 3 ? 0.85 : 0.35)) {
    const c = CORNERS[Math.floor(R() * 4)];
    let d = "";
    const rays = 3 + Math.floor(R() * 3);
    for (let i = 0; i < rays; i++) {
      let x = 6, y = 6, a = 0.15 + (i / rays) * 1.25 + R() * 0.2;
      d += `M${x} ${y}`;
      const segs = 3 + Math.floor(R() * 3);
      for (let s = 0; s < segs; s++) {
        a += (R() - 0.5) * 0.7;
        const l = 10 + R() * 18;
        x += Math.cos(a) * l; y += Math.sin(a) * l;
        d += `L${f1(x)} ${f1(y)}`;
        if (R() < 0.35) d += `M${f1(x)} ${f1(y)}l${f1(Math.cos(a + 0.9) * 9)} ${f1(Math.sin(a + 0.9) * 9)}M${f1(x)} ${f1(y)}`;
      }
    }
    pics.push([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">` +
         `<path d="${d}" fill="none" stroke="#0a1a33" stroke-opacity=".35" stroke-width="2" transform="translate(.8 .8)"/>` +
         `<path d="${d}" fill="none" stroke="#f2f9ff" stroke-opacity=".75" stroke-width="1"/></svg>`, 120, 120]);
    h += `<div class="wn-crack wn-${c}" data-b="${pics.length - 1}"></div>`;
  }
  return { html: `<div class="wn-rime"></div>${h}<div class="wn-sheen"></div>`, pics };
}

// ───── Анимации снега при смене версии ─────
function layer() {
  let box = document.getElementById("wnParticles");
  if (!box) {
    box = document.createElement("div");
    box.id = "wnParticles";
    box.setAttribute("aria-hidden", "true");
    document.body.append(box);
  }
  return box;
}
// снег сдувает: комочки разлетаются вверх-вбок и падают; если снега не было — откалываются льдинки
function blowAway(el, level) {
  if (reduce()) return;
  const snow = el.querySelector(":scope > .wn-snow");
  const r = (snow || el).getBoundingClientRect();
  if (!r.width) return;
  const box = layer();
  const n = snow ? 8 + level * 7 : 14;
  const wind = Math.random() < 0.5 ? -1 : 1;
  for (let i = 0; i < n; i++) {
    const p = document.createElement("i");
    const s = snow ? 3 + Math.random() * 5 : 3 + Math.random() * 4;
    const y = snow ? r.top + r.height * (0.2 + Math.random() * 0.4) : r.top + Math.random() * r.height * 0.45;
    const x = snow ? r.left + Math.random() * r.width : (Math.random() < 0.5 ? r.left : r.right) + (Math.random() - 0.5) * 16;
    if (!snow) p.className = "sh";
    p.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s * (snow ? 1 : 1.8)}px`;
    box.append(p);
    const dx = wind * (20 + Math.random() * 70), up = -(18 + Math.random() * 45);
    p.animate([
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.55}px,${up}px) scale(.95)`, opacity: 0.95, offset: 0.35 },
      { transform: `translate(${dx}px,${up + 70 + Math.random() * 50}px) scale(.25)`, opacity: 0 }
    ], { duration: 750 + Math.random() * 500, easing: "cubic-bezier(.2,.6,.4,1)", delay: Math.random() * 120 })
      .onfinish = () => p.remove();
  }
}
// снег нападывает: хлопья сыплются сверху и оседают на карточке
function snowIn(el) {
  el.classList.remove("wn-settle");
  void el.offsetWidth;
  el.classList.add("wn-settle");
  setTimeout(() => el.classList.remove("wn-settle"), 1300);
  const snow = el.querySelector(":scope > .wn-snow");
  if (!snow || reduce()) return;
  const r = snow.getBoundingClientRect();
  if (!r.width) return;
  const box = layer();
  for (let i = 0; i < 18; i++) {
    const p = document.createElement("i");
    const s = 2.5 + Math.random() * 4;
    p.style.cssText = `left:${r.left + Math.random() * r.width}px;top:${r.top - 70 - Math.random() * 50}px;width:${s}px;height:${s}px`;
    box.append(p);
    p.animate([
      { transform: "translate(0,0)", opacity: 0 },
      { opacity: 1, offset: 0.2 },
      { transform: `translate(${(Math.random() - 0.5) * 24}px,${80 + Math.random() * 40}px)`, opacity: 0 }
    ], { duration: 650 + Math.random() * 450, easing: "cubic-bezier(.5,0,.9,.6)", delay: Math.random() * 350 })
      .onfinish = () => p.remove();
  }
}

// Узоры и сугроб готовятся только когда карточка близко к экрану (за 400px), а не все сразу при загрузке:
// иначе на телефоне первые секунды всё подвисает.
let near = null;
function whenNear(el, fn) {
  if (!("IntersectionObserver" in window)) return fn();
  if (!near) near = new IntersectionObserver((list) => list.forEach((e) => {
    if (!e.isIntersecting) return;
    near.unobserve(e.target);
    const go = e.target._wnNear; delete e.target._wnNear;
    if (go) go();
  }), { rootMargin: "400px 0px" });
  el._wnNear = fn;
  near.observe(el);
}

// ───── Главное ─────
export function winterize(el, id, kind = "card") {
  if (!el || el.dataset.winter) return;
  el.dataset.winter = "1";
  const seed = String(id || Math.random());
  const R = rng(seed);
  const r = R();
  const level = r < 0.2 ? 0 : r < 0.48 ? 1 : r < 0.8 ? 2 : 3;   // снег: нет / немного / средне / много
  const ice = 1 + Math.floor(R() * 3);                          // лёд: 1…3
  el.classList.add("wc", "wc-" + kind, "wn-i" + ice);

  const fr = document.createElement("div");
  fr.className = "wn-frost";
  fr.setAttribute("aria-hidden", "true");
  const f = frost(seed, ice, kind);
  fr.innerHTML = f.html;     // только наша собственная разметка, без пользовательских данных
  const fill = () => fr.querySelectorAll("[data-b]").forEach((box) => {
    const [svg, w, h] = f.pics[+box.dataset.b];
    box.append(bitmapImg(svg, w, h));
  });
  el.append(fr);

  if (level) {
    const sn = document.createElement("div");
    sn.className = "wn-snow";
    sn.setAttribute("aria-hidden", "true");
    el.append(sn);
    const radius = kind === "row" ? 14 : 28;
    let lastW = 0;
    // ширина известна только когда карточка на странице; при смене ширины сугроб строится заново под неё
    const grow = () => new ResizeObserver(() => {
      const w = Math.round(el.offsetWidth);
      if (!w || w === lastW) return;
      lastW = w;
      const d = drift(seed, level, w, radius, kind === "row" ? 0.5 : 1);
      sn.style.cssText = `top:${-d.top}px;left:${-d.left}px;height:${d.height}px`;
      sn.replaceChildren(bitmapImg(d.svg, w + d.left * 2, d.height));
    }).observe(el);
    whenNear(el, () => { fill(); grow(); });
  } else whenNear(el, fill);

  // следим за переключением версий: класс ver-on появляется — снег сдувает, исчезает — снег нападывает
  let on = el.classList.contains("ver-on");
  new MutationObserver(() => {
    const now = el.classList.contains("ver-on");
    if (now === on) return;
    on = now;
    if (now) blowAway(el, Math.max(level, 1)); else snowIn(el);
  }).observe(el, { attributes: true, attributeFilter: ["class"] });
  return el;
}
