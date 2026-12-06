// ═══ Хаос: буквы в анкете дрожат и «бегают» (как при дислексии) ═══
// Подключается в реестре js/config/character-features.js (раздел EFFECTS). Стили: css/effects/chaos.css.
let dzTimer = null;
export function dyslexia(root) {
  if (dzTimer) { clearInterval(dzTimer); dzTimer = null; }
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;   // если у человека отключены анимации

  // 1) находим весь текст (картинки, жирный, ссылки и т.д. остаются как были)
  const nodes = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) if (walker.currentNode.nodeValue.trim()) nodes.push(walker.currentNode);
  const total = nodes.reduce((n, t) => n + t.nodeValue.replace(/\s/g, "").length, 0);
  const p = Math.min(0.5, 700 / Math.max(total, 1));   // трясутся не все буквы, чтобы длинная анкета не тормозила
  const r = (a, b) => (a + Math.random() * (b - a)).toFixed(2);

  // 2) режем текст на слова и буквы
  const words = [];
  for (const node of nodes) {
    const frag = document.createDocumentFragment();
    for (const part of node.nodeValue.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { frag.append(part); continue; }
      const w = document.createElement("span");
      w.className = "dz-w";
      const letters = [];
      for (const ch of part) {
        const s = document.createElement("span");
        s.textContent = ch;
        if (Math.random() < p) {
          const run = Math.random() < 0.15;                       // часть букв «убегает» сильнее
          s.className = "dz" + (run ? " run" : "");
          s.style.cssText = "--x:" + r(-1.5, 1.5) * (run ? 4 : 1) + "px;--y:" + r(-2.5, 2.5) * (run ? 2 : 1) + "px;" +
            "--r:" + r(-9, 9) + "deg;--d:" + r(0.35, 1.3) + "s;--dl:-" + r(0, 1.3) + "s";
        }
        w.append(s);
        letters.push(s);
      }
      frag.append(w);
      if (letters.length > 2) words.push(letters);
    }
    node.replaceWith(frag);
  }

  // 3) две соседние буквы меняются местами, ненадолго «застревают» и возвращаются
  if (!words.length) return;

  const swapPair = (a, b) => {
    [a.textContent, b.textContent] = [b.textContent, a.textContent];
    a.classList.add("sw"); b.classList.add("sw");           // лёгкая анимация при каждой смене
    setTimeout(() => { a.classList.remove("sw"); b.classList.remove("sw"); }, 300);
  };

  dzTimer = setInterval(() => {
    for (let k = 0; k < 4; k++) {                            // было 3 за раз
      const l = words[(Math.random() * words.length) | 0];
      const i = (Math.random() * (l.length - 1)) | 0;
      const a = l[i], b = l[i + 1];
      if (a.dataset.busy || b.dataset.busy) continue;        // эти буквы уже поменяны, не трогаем
      a.dataset.busy = b.dataset.busy = "1";
      swapPair(a, b);
      setTimeout(() => {
        swapPair(a, b);                                      // возвращаем на место
        delete a.dataset.busy; delete b.dataset.busy;
      }, 900 + Math.random() * 1100);                        // было 350–850 мс, стало 900–2000 мс
    }
  }, 250);                                                   // было 500 мс, стало 250
}