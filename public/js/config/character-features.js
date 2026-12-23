// ══════════════════════════════════════════════════════════════════════════════════════════
//  РЕЕСТР «ПРИКОЛЮХ» ПЕРСОНАЖЕЙ — единственный файл, который нужно править, чтобы добавить новое.
//  Два раздела:
//    1) VERSIONS — кнопки-версии анкеты (Заражение, Слияние…). У персонажа появляется кнопка-переключатель
//       «показать другую версию»: своё имя/титул/цитата/арты/анкета, свой лор, отношения и доп. сведения, своя тема.
//    2) EFFECTS  — эффекты без кнопки (Хаос: дрожащие буквы). Включаются для указанных персонажей сами.
//  Как добавить новое — подробно в docs/HELP-WITH-NEW-BUTTON.md. Коротко — скопируй шаблон ниже и заполни.
// ══════════════════════════════════════════════════════════════════════════════════════════

import { infection } from "../versions/infection/index.js";
import { SUN_BUTTON_HTML } from "../versions/fusion/sun.js";
import { SHATTER_BUTTON_HTML } from "../versions/shatter/button.js";
import { mountFire } from "../versions/fusion/fire.js";
import { mountShatter } from "../versions/shatter/fx.js";
import { DISTORTED_BUTTON_HTML } from "../versions/distorted/button.js";
import { mountDistorted } from "../versions/distorted/fx.js";
import { THIRST_BUTTON_HTML } from "../versions/thirst/button.js";
import { mountThirst } from "../versions/thirst/fx.js";
import { EPICRISIS_BUTTON_HTML } from "../versions/epicrisis/button.js";
import { dyslexia } from "../effects/chaos.js";

// ───────────────────────────────────────────────────────────────────────────────────────────
//  ШАБЛОН НОВОЙ ВЕРСИИ (скопируй, раскомментируй, добавь в массив VERSIONS ниже)
//  Минимум: id, label, appliesTo, button.emoji и palette. Всё остальное — по желанию.
// ───────────────────────────────────────────────────────────────────────────────────────────
//  {
//    id: "moonlit",                     // ключ в базе. Латиница/цифры, без пробелов; потом НЕ МЕНЯЙ
//    label: "Лунный облик",             // как называется версия (из него собираются все подписи)
//    appliesTo: ["ID_ПЕРСОНАЖА"],       // чьи это анкеты. "all" — любому персонажу. ID — в адресе: god.html?id=ВОТ_ЭТО
//    editors: { premium: true },        // кто правит: админ Premium. Уже стоит по умолчанию, можно не писать
//    button: { emoji: "🌙", color: "#6ea8ff" },   // кнопка: эмодзи в круге и её цвет
//    palette: {                         // цвета страницы этой версии (тёмная тема). Всё — обычные hex-цвета
//      accent: "#6ea8ff", bg: "#050a1a", glow: "#10224a", panel: "#101a35",
//      text: "#e9effd", muted: "#9fb1d8", line: "#2c4a8a"
//    },
//    texts: { hintOff: "Показать лунный облик", hintOn: "Вернуть обычный вид" },   // подсказки кнопки (по желанию)
//  },
//
//  Если у версии появляются свои анимации — положи CSS в css/versions/<id>.css, подключи в css/main.css,
//  а JS-часть (фон, украшения) — в js/versions/<id>/ и подключи полями mount / decor (смотри Заражение).

export const VERSIONS = [
  // ── Заражение: большая версия, лежит отдельным модулем (js/versions/infection/, css/versions/infection.css) ──
  infection,

  // ── Слияние: версия только для Бога Солнца и Света. Рабочий пример «обычной» версии с собственным оформлением ──
  {
    id: "fusion",
    legacy: true,                             // старые данные лежат в characters/{id}.fusion (у новых версий этого поля нет)
    css: "own",                               // тема описана вручную в css/versions/fusion.css, генерировать не нужно
    label: "Слияние",
    appliesTo: ["RthAn71mbdT8Mq5kpwVy"],      // ID Бога Солнца и Света
    editors: { premium: true, uidsField: "fusionEditors" },   // правит админ Premium и те, кто записан в fusionEditors у этого бога
    button: { className: "sun-btn", html: SUN_BUTTON_HTML },
    mount: mountFire,                         // пламя на фоне страницы, когда у бога есть Слияние
    swapFx: { out: "burn", in: "rise", ms: 750 },   // анимация смены: сгорание → возрождение
    texts: {
      hintOn: "Развеять Слияние", hintOff: "Показать Слияние",
      heading: "Слияние: ", headingNew: "Новое Слияние: ",
      anketa: "Анкета (Слияние)", del: "Удалить Слияние",
      confirmDel: "Удалить Слияние? Его имя, титул, цитата, арты и анкета пропадут.",
      name: "Имя (Слияние)", title: "Титул Бога (Слияние)", quote: "Цитата (Слияние)",
      edit: "Редактировать Слияние", create: "+ Создать Слияние",
      pageTitle: "Слияние — Lumenia", requestTitle: " — Слияние",
      notApplicable: "Слияние можно создать только у Бога Солнца и Света."
    }
  },
  // ── Дробление: версия только для Эвриэля (блёклая тема, кнопка-кружок с трещинами) ──
  {
    id: "shatter",
    label: "Дробление",
    appliesTo: ["0lEBno6GCqclEI7nrD0P"],                 // ← вставь ID Эвриэля (в адресе его страницы: god.html?id=ВОТ_ЭТО)
    editors: { premium: true, uidsField: "shatterEditors" },   // правят админы Premium и те, кто записан в shatterEditors у этого бога
    button: { className: "shatter-btn", html: SHATTER_BUTTON_HTML, color: "#c9cce0" },
    mount: mountShatter,
    palette: {
      accent: "#b9bdd0", bg: "#08090c", glow: "#1b1d26", panel: "#14151b",
      text: "#e6e7ec", muted: "#9a9cab", line: "#4a4d5c"
    },
    texts: { hintOn: "Собрать воедино", hintOff: "Показать Дробление" },
  },

  // ── Искажённая форма Пьера: включена у всех по умолчанию (forced), кнопка заперта, правят только админы Premium ──
  {
    id: "distorted",
    label: "Искажённая форма",
    appliesTo: ["mJcwqvflSwUYZ5xnytvE"],
    forced: true,                               // версия открывается сама, вернуться к обычной нельзя
    editors: { premium: true },                 // создают и правят только админы Premium
    button: { className: "dz-btn", html: DISTORTED_BUTTON_HTML, color: "#d12234" },
    mount: mountDistorted,
    palette: {
      accent: "#d12234", bg: "#0a0305", glow: "#2e060d", panel: "#170608",
      text: "#f3e6d8", muted: "#c49a8f", line: "#6b1420"
    },
    texts: { hintOn: "Назад пути нет…", hintOff: "Назад пути нет…", hintLocked: "Назад пути нет…" },
  },

  // ── Голод и Жажда: версия Богини Голода и Жажды (кнопка-стопка, страница наполняется розовым пойлом) ──
  {
    id: "thirst",
    label: "Голод и Жажда",
    appliesTo: ["PAiMO4aIeMs3n4554Qwn"],          // ID Богини Голода и Жажды
    editors: { premium: true },
    button: { className: "thirst-btn", html: THIRST_BUTTON_HTML, color: "#ff5fa2" },
    mount: mountThirst,
    palette: {
      accent: "#ff5fa2", bg: "#3a0f2b", glow: "#6e2154", panel: "#1f0b1a",
      text: "#fde8f2", muted: "#d59cba", line: "#7a2a57"
    },
    texts: { hintOn: "Вернуть обычный вид", hintOff: "Налить до краёв" },
  },

  // ── Эпикриз: слившиеся Мортус и Каррон, Бог чумы и болезней (кнопка — крутящийся зелёный вихрь) ──
  {
    id: "epicrisis",
    label: "Эпикриз",
    appliesTo: ["4YrsPQCqudVIoKAOCrbV"],          // ID Мортуса и Каррона
    editors: { premium: true, uidsField: "ownerUids" },   // правят админы Premium и хозяева персонажа («Играет: …»)
    button: { className: "epicrisis-btn", html: EPICRISIS_BUTTON_HTML, color: "#39ff14" },
    palette: {
      accent: "#3fbf2a", bg: "#030a04", glow: "#0f3d12", panel: "#0a1a0c",
      text: "#e6f5e3", muted: "#93bd8e", line: "#24602a"
    },
    texts: { hintOn: "Вернуть Мортуса и Каррона", hintOff: "Показать Эпикриза" },
  },
];

// ───────────────────────────────────────────────────────────────────────────────────────────
//  ЭФФЕКТЫ БЕЗ КНОПКИ
//  { id, appliesTo: [ID…], anketa: (элемент) => … }  — anketa вызывается после показа текста анкеты (в любой версии)
// ───────────────────────────────────────────────────────────────────────────────────────────
export const EFFECTS = [
  { id: "chaos", label: "Хаос: дрожащие буквы", appliesTo: ["yzb047UhXc9HGHShhhhc"], anketa: dyslexia },
];
