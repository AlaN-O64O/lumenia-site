// ══════════════════════════════════════════════════════════════════════
// СНЕГОПАД. Подключает js/core/season.js, когда включена зима.
// Один <canvas id="snow"> поверх страницы, клики проходят сквозь него.
//   • три слоя: дальний (мелкий, медленный, бледный), средний и ближний (крупные хлопья и редкие кристаллики)
//   • общий ветер с порывами, каждая снежинка ещё и сама покачивается
//   • снежинки заранее рисуются в маленькие картинки-«спрайты» (так быстрее, чем рисовать каждую заново)
//   • бережём телефон: число снежинок зависит от размера экрана, вкладка в фоне — снег на паузе
//   • у кого в системе включено «уменьшить движение» — снег не идёт
//   • днём хлопья с голубоватой тенью, иначе белое на светлом фоне не видно
// ══════════════════════════════════════════════════════════════════════
(function () {
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (document.getElementById("snow")) return;

  var root = document.documentElement;
  var canvas, ctx, W = 0, H = 0, DPR = 1;
  var flakes = [];
  var sprites = {};          // готовые картинки снежинок под текущую тему
  var last = 0, running = false, wind = 0, t = 0;

  // слой: размер, скорость падения (px/с), прозрачность, доля от всех снежинок
  var LAYERS = [
    { r: [1.1, 1.9], v: [14, 26], a: [0.35, 0.6], share: 0.55 },
    { r: [1.9, 3.0], v: [26, 44], a: [0.5, 0.8], share: 0.33 },
    { r: [3.0, 4.6], v: [44, 70], a: [0.65, 0.9], share: 0.12 }
  ];
  var rnd = function (a, b) { return a + Math.random() * (b - a); };
  var isDay = function () { return root.getAttribute("data-theme") === "light"; };

  // ───── спрайты ─────
  function softSprite(day) {
    var S = 32, c = document.createElement("canvas"); c.width = c.height = S;
    var g = c.getContext("2d");
    if (day) { g.shadowColor = "rgba(70, 120, 190, .75)"; g.shadowBlur = 5; }
    var gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2 - 6);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.55, "rgba(255,255,255,.85)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 6, 0, Math.PI * 2); g.fill();
    return c;
  }
  // шестилучевой кристаллик
  function crystalSprite(day) {
    var S = 64, c = document.createElement("canvas"); c.width = c.height = S;
    var g = c.getContext("2d");
    g.translate(S / 2, S / 2);
    g.strokeStyle = day ? "#ffffff" : "rgba(240, 248, 255, .95)";
    g.lineCap = "round";
    g.lineWidth = 2.4;
    g.shadowColor = day ? "rgba(60, 110, 185, .85)" : "rgba(170, 210, 255, .9)";
    g.shadowBlur = day ? 4 : 6;
    for (var i = 0; i < 6; i++) {
      g.save();
      g.rotate(i * Math.PI / 3);
      g.beginPath();
      g.moveTo(0, 0); g.lineTo(0, -22);
      g.moveTo(0, -9);  g.lineTo(-6, -15); g.moveTo(0, -9);  g.lineTo(6, -15);
      g.moveTo(0, -16); g.lineTo(-4, -20); g.moveTo(0, -16); g.lineTo(4, -20);
      g.stroke();
      g.restore();
    }
    g.fillStyle = "#fff";
    g.beginPath(); g.arc(0, 0, 3, 0, Math.PI * 2); g.fill();
    return c;
  }
  function buildSprites() {
    var day = isDay();
    sprites = { soft: softSprite(day), crystal: crystalSprite(day) };
  }

  // ───── снежинки ─────
  function makeFlake(L, anywhere) {
    var layer = LAYERS[L];
    var r = rnd(layer.r[0], layer.r[1]);
    return {
      L: L, r: r,
      x: rnd(-20, W + 20),
      y: anywhere ? rnd(-H * 0.1, H) : rnd(-60, -10),
      v: rnd(layer.v[0], layer.v[1]),
      a: rnd(layer.a[0], layer.a[1]),
      sway: rnd(8, 26) * (L + 1) / 2,          // размах покачивания
      fq: rnd(0.4, 1.2),                        // частота покачивания
      ph: rnd(0, Math.PI * 2),
      rot: rnd(0, Math.PI * 2), spin: rnd(-0.8, 0.8),
      crystal: L === 2 && Math.random() < 0.3   // часть ближних — кристаллики
    };
  }
  function populate() {
    var area = W * H;
    var total = Math.round(Math.min(W < 700 ? 50 : 100, area / 15000) * cut);   // снег лёгкий, фоном
    flakes = [];
    LAYERS.forEach(function (layer, L) {
      var n = Math.round(total * layer.share);
      for (var i = 0; i < n; i++) flakes.push(makeFlake(L, true));
    });
  }

  function resize() {
    DPR = 1;   // снежинки мягкие, чёткость экрана им не нужна, а рисовать в 4 раза меньше точек
    var nw = window.innerWidth, nh = window.innerHeight;
    var grew = Math.abs(nw - W) > 80 || !flakes.length;   // на телефоне высота «прыгает» от адресной строки — не пересоздаём
    W = nw; H = nh;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (grew) populate();
  }

  // ───── страховка для слабых устройств ─────
  // Снег сам следит, успевает ли браузер рисовать. Если кадры долгие (меньше ~35 в секунду),
  // снежинок становится вдвое меньше; если и это не помогло два раза подряд — снег выключается совсем.
  var cut = 1, slowSum = 0, slowN = 0, warm = 0, tick = 0, odd = 0;
  // на телефоне снег рисуется 30 раз в секунду вместо 60: глазу почти незаметно, а работы вдвое меньше
  var half = window.matchMedia("(pointer: coarse), (max-width: 700px)").matches;
  function watch(raw) {
    if (warm < 90) { warm++; return; }            // первые полторы секунды страница ещё грузится — не считаем
    slowSum += raw; slowN++;
    if (slowN < 120) return;
    var avg = slowSum / slowN;
    slowSum = 0; slowN = 0;
    if (avg < 28) return;
    if (cut <= 0.25) { stop(); canvas.remove(); off = true; return; }
    cut /= 2;
    flakes = flakes.filter(function (_, i) { return i % 2 === 0; });
  }

  // ───── кадр ─────
  function frame(now) {
    if (!running) return;
    var raw = now - tick; tick = now;
    if (raw < 250) watch(raw);                     // долгие паузы (вкладка была скрыта) не в счёт
    if (half && (++odd & 1)) { requestAnimationFrame(frame); return; }   // телефон: рисуем через кадр
    var dt = Math.min((now - last) / 1000, 0.05);   // после паузы не телепортируем снежинки
    last = now; t += dt;

    // ветер: медленная волна + редкие порывы
    wind = Math.sin(t * 0.11) * 9 + Math.sin(t * 0.37 + 1.3) * 4;

    ctx.clearRect(0, 0, W, H);
    if (document.body && document.body.classList.contains("ver-page")) {   // на страницах версий своё оформление
      requestAnimationFrame(frame); return;
    }
    var soft = sprites.soft, crystal = sprites.crystal;
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.ph += f.fq * dt;
      f.y += f.v * dt;
      f.x += (wind * (0.5 + f.L * 0.35) + Math.cos(f.ph) * f.sway) * dt;
      if (f.y > H + 12 || f.x < -40 || f.x > W + 40) {
        var n = makeFlake(f.L, false);
        if (f.x < -40) n.x = W + 20; else if (f.x > W + 40) n.x = -20;
        flakes[i] = f = n;
      }
      ctx.globalAlpha = f.a;
      if (f.crystal) {
        f.rot += f.spin * dt;
        var cs = f.r * 4.2;
        ctx.save();
        ctx.translate(f.x, f.y); ctx.rotate(f.rot);
        ctx.drawImage(crystal, -cs / 2, -cs / 2, cs, cs);
        ctx.restore();
      } else {
        var s = f.r * 4;   // в спрайте круг с мягким краем занимает середину, по бокам — запас под тень
        ctx.drawImage(soft, f.x - s / 2, f.y - s / 2, s, s);
      }
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  var off = false;
  function start() { if (running || off) return; running = true; warm = 0; last = tick = performance.now(); requestAnimationFrame(frame); }
  function stop() { running = false; }

  function init() {
    canvas = document.createElement("canvas");
    canvas.id = "snow";
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:60";
    document.body.appendChild(canvas);
    ctx = canvas.getContext("2d");
    buildSprites();
    resize();
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", function () { document.hidden ? stop() : start(); });
    // сменили день/ночь — перерисовываем спрайты под новую тему
    new MutationObserver(buildSprites).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    start();
  }

  if (document.body) init();
  else document.addEventListener("DOMContentLoaded", init);
})();
