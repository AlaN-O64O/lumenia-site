// Фон Дробления: бледный туман, застывшие осколки и призрачный круг из 5 дуг. Стили — css/versions/shatter.css (#shatter-fx).
export function mountShatter() {
  if (document.getElementById("shatter-fx")) return;
  const f = document.createElement("div");
  f.id = "shatter-fx";
  const r = (a, b) => (a + Math.random() * (b - a)).toFixed(2);

  // Туман
  let h = "";
  for (let i = 0; i < 5; i++) h += `<u style="--x:${r(-10, 80)}%;--y:${r(-10, 75)}%;--w:${r(35, 60)}vw;--d:${r(18, 32)}s;--dl:-${r(0, 20)}s"></u>`;

  // Призрачный круг из 5 дуг
  const R = 44, pt = (deg) => { const a = ((deg - 90) * Math.PI) / 180; return [50 + R * Math.cos(a), 50 + R * Math.sin(a)].map((n) => n.toFixed(1)); };
  let arcs = "";
  for (let i = 0; i < 5; i++) {
    const [x1, y1] = pt(i * 72 + 4), [x2, y2] = pt((i + 1) * 72 - 4);
    const m = ((i * 72 + 36) * Math.PI) / 180;
    arcs += `<path style="--dx:${(Math.sin(m) * 4).toFixed(1)}px;--dy:${(-Math.cos(m) * 4).toFixed(1)}px" d="M${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}"/>`;
  }
  h += `<svg class="sh-ring" viewBox="0 0 100 100" aria-hidden="true">${arcs}</svg>`;

  // Осколки
  for (let i = 0; i < 18; i++) h += `<i style="--x:${r(0, 98)}%;--y:${r(0, 95)}%;--s:${r(10, 34)}px;--r:${r(0, 360)}deg;--dx:${r(-40, 40)}px;--dy:${r(-70, 20)}px;--d:${r(9, 18)}s;--dl:-${r(0, 18)}s"></i>`;

  f.innerHTML = h;
  document.body.prepend(f);
}