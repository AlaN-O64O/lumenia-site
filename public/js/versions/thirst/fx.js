// Фон версии Богини Голода и Жажды: при открытии страница плавно наполняется розовым пойлом примерно на 2/3 экрана.
// По поверхности катятся волны, со дна поднимаются пузырьки, над жидкостью стелется дымка, а всю страницу укрывает лёгкий розовый туман.
// На телефоне и при «уменьшить анимацию» пузырьков меньше. Стили: css/versions/thirst.css (#thirst-fx)

// Волна на ширину 1200: 4 гребня по 300. Слой шириной 200% едет на −50% (2 гребня) — шов не виден
const WAVE = "M0 30 C75 6 225 6 300 30 S525 54 600 30 S825 6 900 30 S1125 54 1200 30 V60 H0Z";

export function mountThirst() {
  if (document.getElementById("thirst-fx")) return;

  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const r = (a, b) => (a + Math.random() * (b - a)).toFixed(1);

  const f = document.createElement("div");
  f.id = "thirst-fx";

  const waves = [1, 2, 3].map((n) =>
    `<svg class="th-wave th-wave${n}" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true"><path d="${WAVE}"/></svg>`
  ).join("");

  // Дымка над поверхностью
  let mist = "";
  for (let i = 0; i < 5; i++) mist += `<u style="--x:${r(-15, 80)}%;--w:${r(30, 55)}vw;--d:${r(16, 28)}s;--dl:-${r(0, 20)}s"></u>`;

  // Пузырьки: всплывают со дна до поверхности
  let bubbles = "";
  const n = fine ? 50 : 22;
  for (let i = 0; i < n; i++) {
    bubbles += `<i style="--x:${r(1, 98)}%;--s:${r(4, 15)}px;--sw:${r(-24, 24)}px;--d:${r(6, 14)}s;--dl:-${r(0, 14)}s"></i>`;
  }

  f.innerHTML = `<div class="th-sea"><div class="th-bob">${waves}<div class="th-body">${bubbles}</div><div class="th-mist">${mist}</div></div></div>`;
  document.body.prepend(f);

  // Лёгкая розовая дымка поверх всей страницы (ниже шапки и окон, клики проходят насквозь)
  const haze = document.createElement("div");
  haze.id = "thirst-haze";
  let hz = "";
  for (let i = 0; i < (fine ? 10 : 6); i++) hz += `<u style="--x:${r(-20, 70)}%;--y:${r(-10, 80)}%;--w:${r(45, 80)}vw;--d:${r(22, 38)}s;--dl:-${r(0, 30)}s"></u>`;
  haze.innerHTML = hz;
  document.body.append(haze);
}
