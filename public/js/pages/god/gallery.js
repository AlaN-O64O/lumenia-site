// Галерея артов — стопка карточек (по кругу, если артов 3 и больше).
// Видна только верхняя картинка. Остальные ждут ЗА краем сцены и вылетают оттуда вслед за пальцем или по стрелке,
// чуть наклоняясь и светлея. Из-за передней ничего не просвечивает, поэтому форма картинок не важна.
import { $ } from "../../lib/dom.js";

let stackCleanup = null;   // снимает обработчик resize у старой галереи

function initStack(arts) {
  const stage = $("stage");
  const n = arts.length;
  const circular = n >= 3;
  let index = 0;
  let dx = 0;

  function fit(img) {
    if (!img.naturalWidth) return;
    const k = Math.min(stage.clientWidth / img.naturalWidth, stage.clientHeight / img.naturalHeight);
    img.style.width = img.naturalWidth * k + "px";
    img.style.height = img.naturalHeight * k + "px";
  }

  const cards = arts.map((src) => {
    const img = document.createElement("img");
    img.className = "card-img";
    img.draggable = false;
    img.onload = () => fit(img);
    img.src = src;
    stage.append(img);
    return img;
  });
  const prevOff = new Array(n).fill(null);

  const canNext = () => circular || index < n - 1;
  const canPrev = () => circular || index > 0;

  function offsetOf(i) {
    let off = i - index;
    if (circular) {
      off = ((off % n) + n) % n;
      if (off === n - 1) off = -1;
    }
    return off;
  }

  // Видна только верхняя картинка. Остальные ждут ЗА краем экрана (справа или слева)
  // и «вылетают» оттуда вслед за пальцем или по стрелке. Поэтому форма картинок не важна:
  // из-за передней ничего не просвечивает.
  function layout() {
    const W = stage.clientWidth;
    const OUT = W * 1.1;                          // за краем сцены
    const p = Math.min(Math.abs(dx) / OUT, 1);    // насколько далеко утащили
    cards.forEach((card, i) => {
      const off = offsetOf(i);
      let x = 0, s = 1, o = 1, b = 1, r = 0, z = 100 - Math.abs(off);

      if (off === 0) {
        // текущая: уезжает за край, чуть наклоняясь и темнея
        if (dx < 0) x = canNext() ? dx : dx * 0.3;
        else        x = canPrev() ? dx : dx * 0.2;
        const q = Math.min(Math.abs(x) / OUT, 1);
        r = (x / W) * 7; s = 1 - q * 0.06; b = 1 - q * 0.35; z = 200;
      } else if (off === 1) {
        // следующая: ждёт справа за краем, при свайпе влево вылетает оттуда
        x = OUT; s = 0.94; b = 0.65; o = 0; z = 150;
        if (dx < 0 && canNext()) {
          const q = Math.min(-dx / OUT, 1);
          x = OUT + dx; s = 0.94 + 0.06 * q; b = 0.65 + 0.35 * q; o = 1; r = -(1 - q) * 3;
        }
      } else if (off === -1) {
        // предыдущая: ждёт слева за краем
        x = -OUT; s = 0.94; b = 0.65; o = 0; z = 150;
        if (dx > 0 && canPrev()) {
          const q = Math.min(dx / OUT, 1);
          x = -OUT + dx; s = 0.94 + 0.06 * q; b = 0.65 + 0.35 * q; o = 1; r = (1 - q) * 3;
        }
      } else {
        // все остальные далеко: справа за краем, невидимы
        x = OUT; s = 0.9; o = 0; b = 0.65; z = 100 - off;
      }

      const T = "translate(-50%, -50%) translateX(" + x + "px) rotate(" + r + "deg) scale(" + s + ")";
      const F = "brightness(" + b + ")";

      // карточка перескакивает с одной стороны на другую (по кругу): делаем это мгновенно, она за краем и не видна
      const was = prevOff[i];
      const jumped = (was === -1 && off >= 1) || (was !== null && was >= 1 && off === -1);
      if (jumped) {
        card.style.transition = "none";
        card.style.transform = T;
        card.style.opacity = 0;
        card.style.filter = F;
        void card.offsetWidth;
        card.style.transition = "";
      }

      card.style.transform = T;
      card.style.opacity = o;
      card.style.filter = F;
      card.style.zIndex = z;
      prevOff[i] = off;
    });
    $("counter").textContent = (index + 1) + " / " + n;
  }

  let startX = null, startT = 0;
  stage.addEventListener("pointerdown", (e) => {
    if (n < 2) return;
    startX = e.clientX; startT = Date.now(); dx = 0;
    stage.classList.add("dragging");
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener("pointermove", (e) => {
    if (startX === null) return;
    dx = e.clientX - startX;
    layout();
  });
  function end() {
    if (startX === null) return;
    const W = stage.clientWidth;
    const fast = Math.abs(dx) > 20 && Math.abs(dx) / (Date.now() - startT) > 0.5;
    if (dx < 0 && canNext() && (dx < -W * 0.2 || fast)) index = (index + 1) % n;
    else if (dx > 0 && canPrev() && (dx > W * 0.2 || fast)) index = (index - 1 + n) % n;
    startX = null; dx = 0;
    stage.classList.remove("dragging");
    layout();
  }
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);

  $("prev").onclick = () => { if (canPrev()) { index = (index - 1 + n) % n; layout(); } };
  $("next").onclick = () => { if (canNext()) { index = (index + 1) % n; layout(); } };
  // галерея пересоздаётся при смене версии, поэтому resize-обработчик нужно снимать
  if (stackCleanup) stackCleanup();
  const onResize = () => { cards.forEach(fit); layout(); };
  window.addEventListener("resize", onResize);
  stackCleanup = () => window.removeEventListener("resize", onResize);

  layout();
}

// Показывает галерею артов нужной версии (пересоздаётся при каждой смене версии).
// v — данные версии: { arts: "ссылка ссылка…", avatar }. Нет артов — берётся аватарка.
export function renderGallery(v) {
  const arts = (v.arts || "").split(/\s+/).filter(Boolean);
  if (arts.length === 0 && v.avatar) arts.push(v.avatar);

  const old = $("stage");
  old.replaceWith(old.cloneNode(false));   // чистая копия без старых карточек и обработчиков

  $("gallery").classList.toggle("hidden", arts.length === 0);
  if (arts.length === 0) return;
  const many = arts.length >= 2;
  ["prev", "next", "counter"].forEach((k) => $(k).classList.toggle("hidden", !many));
  initStack(arts);
}
