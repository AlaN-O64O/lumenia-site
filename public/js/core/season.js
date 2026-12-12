// ══════════════════════════════════════════════════════════════════════
// СЕЗОННОЕ ОФОРМЛЕНИЕ — ★ выключатель здесь.
//   WINTER = true  → новогодняя зима: ледяные карточки со снегом, зимнее небо и людской мир, лёгкий снегопад,
//                    колпаки вместо корон, снежинки у Premium, ледяной Цвитор
//   WINTER = false → сайт выглядит как обычно (все зимние стили спят: они срабатывают только при классе html.winter)
// Подключается в <head> каждой страницы (и Цвитора) до стилей, чтобы зима появлялась сразу, без мигания.
// Карта зимних файлов — docs/README.md, раздел «Новогодняя зима».
// ══════════════════════════════════════════════════════════════════════
(function () {
  var WINTER = true;

  if (!WINTER) return;
  document.documentElement.classList.add("winter");

  // остальное — отдельные скрипты рядом (путь берём от этого файла, так он работает и из /social/, и из /edit/)
  var me = document.currentScript;
  if (!me) return;
  var base = me.src.replace(/core\/season\.js.*$/, "");
  function add(src, module) {
    var s = document.createElement("script");
    s.src = base + src;
    if (module) s.type = "module";
    document.head.appendChild(s);
  }
  if (/\/social\//.test(location.pathname)) return;   // в Цвиторе своё оформление (social/js/winter.js), без снегопада
  add("effects/snow.js");
  add("effects/winter-sky.js", true);
})();
