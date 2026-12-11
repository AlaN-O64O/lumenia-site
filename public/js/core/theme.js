// ══════════════════════════════════════════════════════════════════════
// ТЕМЫ САЙТА: день (светлая) и ночь (тёмная) + обои с небом.
// Подключается в <head> каждой страницы ДО css/main.css, чтобы тема включалась без мигания.
//   • выбор запоминается в localStorage (ключ lumenia_theme); если ещё не выбирали — берётся тема телефона/компьютера
//   • кнопка-переключатель рисуется в шапке (header.js), а переключает window.lumeniaTheme.toggle()
//   • обои — блок #sky (небо, солнце, луна, облака, звёзды); их внешний вид целиком в css/themes/day-night.css
// ══════════════════════════════════════════════════════════════════════
(function () {
  var KEY = "lumenia_theme";
  var root = document.documentElement;

  function saved() {
    try { var s = localStorage.getItem(KEY); if (s === "light" || s === "dark") return s; } catch (e) {}
    return "";
  }
  function system() {
    return window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  function apply(t) { root.setAttribute("data-theme", t); }

  apply(saved() || system());

  window.lumeniaTheme = {
    get: function () { return root.getAttribute("data-theme") || "dark"; },
    set: function (t) {
      root.classList.add("theming");                       // на полсекунды включаем плавную смену цветов
      apply(t);
      try { localStorage.setItem(KEY, t); } catch (e) {}
      setTimeout(function () { root.classList.remove("theming"); }, 600);
    },
    toggle: function () { this.set(this.get() === "light" ? "dark" : "light"); }
  };

  // Если человек сам не выбирал — следуем за системной темой
  if (window.matchMedia) {
    var mq = matchMedia("(prefers-color-scheme: light)");
    var onSys = function () { if (!saved()) apply(system()); };
    if (mq.addEventListener) mq.addEventListener("change", onSys);
  }

  // ───── Обои ─────
  var rnd = function (a, b) { return (a + Math.random() * (b - a)).toFixed(2); };

  // Одно облако: нижняя часть и более светлая «шапка» сверху (цвета задаёт CSS: .b и .a)
  var CLOUD =
    '<svg viewBox="0 0 300 120" aria-hidden="true">' +
    '<g class="b"><ellipse cx="78" cy="86" rx="68" ry="26"/><ellipse cx="226" cy="86" rx="66" ry="24"/>' +
    '<rect x="70" y="70" width="160" height="42" rx="21"/><circle cx="118" cy="58" r="36"/><circle cx="182" cy="50" r="44"/></g>' +
    '<g class="a"><circle cx="120" cy="58" r="33"/><circle cx="184" cy="49" r="40"/><ellipse cx="150" cy="78" rx="84" ry="24"/></g>' +
    '</svg>';

  function build() {
    if (document.getElementById("sky")) return;
    var sky = document.createElement("div");
    sky.id = "sky";
    sky.setAttribute("aria-hidden", "true");

    var h = '<div class="l l-night"></div><div class="l l-day"></div>';

    // звёзды (видны ночью)
    h += '<div class="stars">';
    for (var i = 0; i < 90; i++) {
      var s = rnd(1, 2.8);
      h += '<i style="left:' + rnd(0, 100) + '%;top:' + rnd(0, 92) + '%;width:' + s + 'px;height:' + s +
           'px;--d:' + rnd(2.2, 6) + 's;--dl:-' + rnd(0, 6) + 's;--o:' + rnd(0.45, 1) + '"></i>';
    }
    h += '</div>';

    h += '<div class="sun"></div><div class="moon"></div>';

    // облака: золотые днём, серебристые ночью (разные высота, размер и скорость)
    var clouds = [
      [8, 30, 0.95, 140, -20], [22, 22, 0.8, 170, -95], [38, 36, 0.9, 120, -60],
      [52, 26, 0.7, 190, -150], [68, 32, 0.85, 150, -35], [82, 24, 0.7, 210, -120]
    ];
    h += '<div class="clouds">';
    clouds.forEach(function (c) {
      h += '<div class="cloud" style="top:' + c[0] + '%;width:' + c[1] + 'vw;--o:' + c[2] +
           ';--t:' + c[3] + 's;--dl:' + c[4] + 's">' + CLOUD + '</div>';
    });
    h += '</div>';

    sky.innerHTML = h;
    document.body.prepend(sky);
  }

  if (document.body) build();
  else document.addEventListener("DOMContentLoaded", build);
})();
