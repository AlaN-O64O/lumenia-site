// ══════════════════════════════════════════════════════════════════════
// ❄ Цвитор зимой. Работает, только если включена зима (js/core/season.js ставит html.winter).
//   • фон: иней из углов экрана и крупные полупрозрачные кристаллы, которые медленно плывут и вращаются
//   • посты: морозный узор в углу (у разных постов разный)
//   • лайк: из кнопки разлетаются снежинки
// Вид — social/css/winter.css. Узоры — js/effects/frost-gen.js (общий с основным сайтом).
// ══════════════════════════════════════════════════════════════════════
import { rng, frostCorner, crystal, svgImg } from "../../js/effects/frost-gen.js";

// Кристалл со свечением и размытием прямо внутри картинки. Раньше это делали CSS-фильтры на движущемся элементе,
// и браузер пересчитывал их каждый кадр. Картинка рисуется один раз, а двигается уже готовой.
function glowCrystal(svg, blurPx, size) {
  const u = 200 / size;                                   // пикселей в одной единице рисунка
  const inner = svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -150 300 300"><defs>` +
    `<filter id="g" x="-50%" y="-50%" width="200%" height="200%">` +
    `<feGaussianBlur in="SourceGraphic" stdDeviation="${(blurPx * u).toFixed(1)}" result="c"/>` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${(12 * u).toFixed(1)}" result="a"/>` +
    `<feFlood flood-color="#6eb9ff" flood-opacity=".85"/><feComposite in2="a" operator="in" result="g1"/>` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${(30 * u).toFixed(1)}" result="b"/>` +
    `<feFlood flood-color="#5a96ff" flood-opacity=".35"/><feComposite in2="b" operator="in" result="g2"/>` +
    `<feMerge><feMergeNode in="g2"/><feMergeNode in="g1"/><feMergeNode in="c"/></feMerge></filter></defs>` +
    `<g filter="url(#g)">${inner}</g></svg>`;
}

const root = document.documentElement;
const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (root.classList.contains("winter")) {
  background();
  frostPosts();
  likeFlakes();
}

// ───── Фон ─────
function background() {
  const R = rng("cvitor-winter");
  const box = document.createElement("div");
  box.id = "socWinter";
  box.setAttribute("aria-hidden", "true");
  let h = '<div class="sw-glow"></div>';
  for (const c of ["tl", "tr", "bl", "br"]) {
    h += `<div class="sw-fc sw-${c}">${svgImg(frostCorner(R, { reach: 180, stems: 7, haze: 0.4, px: 1, fine: true }))}</div>`;
  }
  // кристаллы: чем «дальше», тем меньше, бледнее и размытее
  const many = window.innerWidth < 700 ? 5 : 8;
  for (let i = 0; i < many; i++) {
    const depth = R();                                   // 0 — близко, 1 — далеко
    const size = Math.round(150 - depth * 95 + R() * 40);
    const blur = depth * 4 + 0.5;
    const st = `left:${(i + 0.15 + R() * 0.7) / many * 100}%;top:${5 + R() * 85}%;width:${Math.round(size * 1.5)}px;` +
      `--o:${(0.42 - depth * 0.24).toFixed(2)};` +
      `--t:${Math.round(26 + R() * 22)}s;--dl:-${Math.round(R() * 30)}s;--sp:${Math.round(70 + R() * 80)}s;` +
      `--dx:${Math.round((R() - 0.5) * 80)}px;--dy:${Math.round(-30 - R() * 60)}px;--dir:${R() < 0.5 ? "normal" : "reverse"}`;
    h += `<div class="sw-x" style="${st}"><div class="sw-xi">${svgImg(glowCrystal(crystal(R, { color: "#c4e2ff", stroke: 2.6 + depth }), blur, size))}</div></div>`;
  }
  box.innerHTML = h;     // только наши собственные SVG
  document.body.prepend(box);
}

// ───── Посты: морозный узор в углу ─────
function frostPosts() {
  const R = rng("cvitor-posts");
  const kinds = [];                                    // 6 заготовок узоров, посты берут их по очереди
  for (let i = 0; i < 6; i++) kinds.push(svgImg(frostCorner(R, { reach: 140 + R() * 40, stems: 3 + Math.floor(R() * 3), haze: 0.3, glow: false })));
  const corners = ["tl", "tr", "br", "tl", "bl", "tr", "tl"];
  let n = 0;
  const dress = (post) => {
    if (post.querySelector(":scope > .sw-frost")) return;
    const k = n++;
    const fr = document.createElement("div");
    fr.className = "sw-frost";
    fr.setAttribute("aria-hidden", "true");
    const size = 80 + (k * 37) % 50;
    let h = `<div class="sw-fc sw-${corners[k % corners.length]}" style="width:${size}px;height:${size}px">${kinds[k % kinds.length]}</div>`;
    if (k % 3 === 1) h += `<div class="sw-fc sw-${corners[(k + 3) % corners.length] === "tl" ? "br" : "tl"}" style="width:${size - 25}px;height:${size - 25}px">${kinds[(k + 2) % kinds.length]}</div>`;
    fr.innerHTML = h + '<div class="sw-sheen"></div>';
    post.append(fr);
  };
  const scan = (node) => {
    if (node.nodeType !== 1) return;
    if (node.matches(".soc-post")) dress(node);
    node.querySelectorAll?.(".soc-post").forEach(dress);
  };
  scan(document.body);
  new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach(scan)))
    .observe(document.body, { childList: true, subtree: true });
}

// ───── Лайк: разлетаются снежинки ─────
function likeFlakes() {
  const R = rng("cvitor-like");
  const flakes = [0, 1, 2].map(() => crystal(R, { color: "#ffffff", stroke: 6 }));
  let layer = null;
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.('.soc-act[title="Нравится"]');
    if (!b || b.disabled || b.classList.contains("on") || reduce()) return;   // снежинки — только когда ставят лайк
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "swBurst";
      layer.setAttribute("aria-hidden", "true");
      document.body.append(layer);
    }
    const r = b.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (let i = 0; i < 11; i++) {
      const p = document.createElement("i");
      const s = 9 + Math.random() * 9;
      p.style.cssText = `left:${cx - s / 2}px;top:${cy - s / 2}px;width:${s}px;height:${s}px`;
      p.innerHTML = flakes[i % 3];
      layer.append(p);
      const a = (i / 11) * Math.PI * 2 + Math.random() * 0.4;
      const d = 30 + Math.random() * 36;
      const rot = (Math.random() - 0.5) * 300;
      p.animate([
        { transform: "translate(0,0) scale(.3) rotate(0deg)", opacity: 0 },
        { transform: `translate(${Math.cos(a) * d * 0.7}px,${Math.sin(a) * d * 0.7}px) scale(1) rotate(${rot * 0.6}deg)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 26}px) scale(.6) rotate(${rot}deg)`, opacity: 0 }
      ], { duration: 900 + Math.random() * 400, easing: "cubic-bezier(.2,.7,.3,1)" }).onfinish = () => p.remove();
    }
  }, true);
}
