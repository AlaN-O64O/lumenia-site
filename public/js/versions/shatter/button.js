// Кнопка Дробления: белый круг с трещинами, при включении распадается на 5 частей. Стили: css/versions/shatter.css
const R = 30;
const pt = (deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [50 + R * Math.cos(a), 50 + R * Math.sin(a)].map((n) => n.toFixed(1));
};
const SHARDS = Array.from({ length: 5 }, (_, i) => {
  const [x1, y1] = pt(i * 72);
  const [x2, y2] = pt((i + 1) * 72);
  const mid = ((i * 72 + 36) * Math.PI) / 180;
  const dx = (Math.sin(mid) * 8).toFixed(1);
  const dy = (-Math.cos(mid) * 8).toFixed(1);
  const rot = [-6, 5, -4, 6, -5][i];
  return `<path class="shard" style="--dx:${dx}px;--dy:${dy}px;--r:${rot}deg" d="M50 50 L${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}Z"/>`;
}).join("");

export const SHATTER_BUTTON_HTML = `
  <span class="halo"></span>
  <svg viewBox="0 0 100 100" aria-hidden="true">
    ${SHARDS}
    <path class="crack" d="M50 50 L45 38 L48 30 M50 50 L62 44 L69 47 M50 50 L58 63 L54 72 M50 50 L39 60 L31 58 M50 50 L37 43 L29 39"/>
  </svg>`;