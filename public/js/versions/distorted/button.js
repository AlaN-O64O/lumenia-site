// Кнопка искажённой формы: тёмный круг с золотым ободом и символом. Она «заперта»: только трясётся. Стили: css/versions/distorted.css
import { SYMBOL_INNER } from "./symbol.js";

export const DISTORTED_BUTTON_HTML = `
  <span class="halo"></span>
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <circle class="face" cx="50" cy="50" r="46"/>
    <g transform="translate(19 19) scale(.62)">${SYMBOL_INNER}</g>
  </svg>`;