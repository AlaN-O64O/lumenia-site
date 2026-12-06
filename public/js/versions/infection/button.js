// Кнопка заражения: звезда в круге, при включении обрастает шипами. Цвета и анимации — css/versions/infection.css (.thorn-btn).
export const THORN_BUTTON_HTML = `
  <span class="halo"></span>
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <g class="thorns">
      <path d="M74 26 L97 3 L82 32Z"/><path d="M26 74 L3 97 L32 80Z"/><path d="M88 60 L104 66 L86 70Z"/>
      <path d="M12 40 L-4 34 L14 30Z"/><path d="M24 22 L12 8 L32 20Z"/><path d="M76 78 L90 92 L70 82Z"/>
      <path d="M50 10 L54 -6 L56 12Z"/>
    </g>
    <circle class="face" cx="50" cy="50" r="40"/>
    <path class="gleam" d="M18 38 A34 34 0 0 1 40 18"/>
    <path class="star" d="M50 20 Q54 46 80 50 Q54 54 50 80 Q46 54 20 50 Q46 46 50 20Z"/>
    <path class="core" d="M50 43 L57 50 L50 57 L43 50Z"/>
  </svg>`;
