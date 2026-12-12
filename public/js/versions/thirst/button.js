// Кнопка версии Богини Голода и Жажды: стеклянная стопка с розовым пойлом. Жидкость покачивается волной,
// при включении стопка наполняется до краёв и в ней поднимаются пузырьки. Стили: css/versions/thirst.css

// Волна поверхности: 10 гребней по 10 единиц, сдвигается на один период (20) по кругу — шов не виден
let wave = "M10 0";
for (let i = 0; i < 10; i++) wave += " q5 -2.6 10 0 q5 2.6 10 0";
wave += " V60 H10Z";

// Внутренность стопки (по ней обрезается жидкость) и сам стакан
const INNER = "M33.5 27 H66.5 L62 74 H38Z";

export const THIRST_BUTTON_HTML = `
  <span class="halo"></span>
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <circle class="th-face" cx="50" cy="50" r="46"/>
    <clipPath id="th-glass-clip"><path d="${INNER}"/></clipPath>
    <g clip-path="url(#th-glass-clip)">
      <g class="th-level">
        <path class="th-liq" d="${wave}"/>
        <circle class="th-bub" cx="44" cy="41" r="1.6"/>
        <circle class="th-bub" cx="53" cy="43" r="1.1"/>
        <circle class="th-bub" cx="58" cy="40" r="1.4"/>
      </g>
    </g>
    <path class="th-glass" d="M32 25 H68 L63 76 H37Z"/>
    <path class="th-base" d="M37 76 H63 L62.4 81 H37.6Z"/>
    <path class="th-shine" d="M36.5 30 L40 71"/>
  </svg>`;
