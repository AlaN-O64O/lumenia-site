// Символ искажённой формы: звезда из 8 стрел. Три слоя со сдвигом дают «глитч» (золото, красный, тёмный центр).
// Классы g1/g2 нужны, чтобы CSS мог дёргать золотой и красный слои (css/versions/distorted.css).
const ARROW = "M50 4 L58 20 L53 20 L53 40 L47 40 L47 20 L42 20Z";
const star = (fill, dx, dy, cls) =>
  `<g class="${cls}" fill="${fill}" transform="translate(${dx} ${dy})">` +
  [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path transform="rotate(${a} 50 50)" d="${ARROW}"/>`).join("") +
  `</g>`;

export const SYMBOL_INNER = star("#d4a73a", 2.2, -1.6, "g1") + star("#d81f2f", -2.2, 1.6, "g2") + star("#1a0508", 0, 0, "g0");
export const symbolSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${SYMBOL_INNER}</svg>`;