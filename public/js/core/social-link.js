// Плашка-ссылка на соцсеть в правом нижнем углу основного сайта. Видна только вошедшим участникам.
// Подключается одной строкой в core/header.js (а он есть на каждой странице):  import "./social-link.js";
// Стили вставляются отсюда же, чтобы не трогать файлы css основного сайта.
import { auth } from "./firebase.js";
import { onAuthStateChanged } from "./sdk/auth.js";

// Адрес пишется относительно страницы (у страниц в edit/ есть <base href="../">, так что работает везде)
const SOCIAL_URL = "social/index.html";

const css = `
.social-fab {
  position: fixed; right: 16px; bottom: 16px; z-index: 50;
  display: inline-flex; align-items: center; gap: 8px;
  padding: 10px 16px; border-radius: 999px;
  background: var(--panel-solid, #1f1830); color: var(--text, #eeeaf5);
  border: 1px solid var(--card-line, #2c3e72);
  box-shadow: 0 4px 16px rgba(0, 0, 0, .35);
  font: 600 14px/1 system-ui, sans-serif; text-decoration: none;
  transition: transform .15s, background .15s;
}
.social-fab:hover { background: var(--panel-hover, #2a2141); transform: translateY(-2px); }
.social-fab svg { width: 18px; height: 18px; color: var(--accent, #e11d48); flex-shrink: 0; }
@media (max-width: 600px) { .social-fab { right: 12px; bottom: 12px; padding: 10px 14px; } }
@media print { .social-fab { display: none; } }
`;

let fab = null;

function show() {
  if (fab) return;
  if (!document.getElementById("social-fab-css")) {
    const style = document.createElement("style");
    style.id = "social-fab-css";
    style.textContent = css;
    document.head.append(style);
  }

  fab = document.createElement("a");
  fab.className = "social-fab";
  fab.href = SOCIAL_URL;
  fab.title = "Соцсеть Lumenia";
  fab.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M21 12a8 8 0 0 1-11.6 7.1L3 20.5l1.5-4.9A8 8 0 1 1 21 12z"/></svg><span>Соцсеть</span>';
  document.body.append(fab);
}

onAuthStateChanged(auth, (user) => {
  if (user) show();
  else if (fab) { fab.remove(); fab = null; }
});