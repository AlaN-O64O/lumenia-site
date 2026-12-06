// Кнопка Слияния: солнце. Цвета и вращение лучей — css/versions/fusion.css (.sun-btn).
export const SUN_BUTTON_HTML = `
  <span class="halo"></span>
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <g class="rays">${Array.from({ length: 12 }, (_, i) => `<path d="M50 3 L57 22 L43 22Z" transform="rotate(${i * 30} 50 50)"/>`).join("")}</g>
    <circle class="sface" cx="50" cy="50" r="24"/>
    <circle class="score" cx="50" cy="50" r="11"/>
  </svg>`;
