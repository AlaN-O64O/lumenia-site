// Пламя на фоне страницы Слияния: языки огня и искры. Строится один раз. Стили — css/versions/fusion.css (#fire).
export function mountFire() {
  if (document.getElementById("fire")) return;
  const f = document.createElement("div");
  f.id = "fire";
  const r = (a, b) => (a + Math.random() * (b - a)).toFixed(2);
  let h = "";
  for (let i = 0; i < 16; i++) h += `<i style="--x:${r(-6, 96)}%;--w:${r(14, 26)}vw;--h:${r(32, 58)}vh;--d:${r(1.4, 2.8)}s;--dl:-${r(0, 3)}s"></i>`;
  for (let i = 0; i < 26; i++) h += `<b style="--x:${r(0, 100)}%;--s:${r(2, 5)}px;--dx:${r(-60, 60)}px;--d:${r(4, 9)}s;--dl:-${r(0, 9)}s"></b>`;
  f.innerHTML = h;
  document.body.prepend(f);
}
