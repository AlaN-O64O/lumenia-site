// ══════════════════════════════════════════════════════════════════════════════════════════
//  ДВИЖОК ВЕРСИЙ ПЕРСОНАЖА. Сам ничего не знает про заражение, Слияние и т.д. — всё берёт из реестра
//  js/config/character-features.js. Страницы (god, gods, редакторы, админка) работают только через этот файл.
//
//  Версия персонажа:  "" — обычная анкета,  либо id версии из реестра ("infected", "fusion", …).
//  Как данные лежат в Firestore:
//    • старые версии (legacy: true): characters/{id}.infected / .fusion, записи лора помечены infected: true / fusion: true
//    • новые версии:                  characters/{id}.versions.<id>,      записи лора помечены ver: "<id>"
// ══════════════════════════════════════════════════════════════════════════════════════════
import { VERSIONS, EFFECTS } from "../config/character-features.js";
import { installThemes } from "./theme.js";
import { sleep } from "../lib/dom.js";

// ───── Подготовка реестра: заполняем недостающее значениями по умолчанию ─────
const defaultTexts = (L) => ({
  hintOn: "Вернуть обычную версию", hintOff: `Показать: ${L}`,
  heading: `${L}: `, headingNew: `Новая версия «${L}»: `,
  anketa: `Анкета (${L})`, del: `Удалить версию «${L}»`,
  confirmDel: `Удалить версию «${L}»? Её имя, титул, цитата, арты и анкета пропадут.`,
  name: `Имя (${L})`, title: `Титул Бога (${L})`, quote: `Цитата (${L})`,
  edit: `Редактировать: ${L}`, create: `+ Создать: ${L}`,
  pageTitle: `${L} — Lumenia`, requestTitle: ` — ${L}`,
  notApplicable: `Версию «${L}» нельзя создать у этого персонажа.`
});

function normalize(raw) {
  const label = raw.label || raw.id;
  const legacy = !!raw.legacy;
  const cls = raw.cls || (legacy ? raw.id : "v-" + raw.id);   // CSS-класс; у новых версий с префиксом v-, чтобы не пересечься с чужими классами
  const palette = raw.palette || null;
  return {
    ...raw,
    label, legacy, cls, palette,
    css: raw.css || "generated",
    appliesTo: raw.appliesTo === "all" ? "all" : Array.isArray(raw.appliesTo) ? raw.appliesTo : [],
    editors: { premium: true, uidsField: null, ...(raw.editors || {}) },
    editBtnClass: raw.editBtnClass || "btn-" + cls,
    button: { color: (palette && palette.accent) || "#a98be8", ...(raw.button || {}) },
    decor: { row: "", corner: "", ...(raw.decor || {}) },
    texts: { ...defaultTexts(label), ...(raw.texts || {}) }
  };
}

const ID_RE = /^[a-z][a-z0-9]{1,24}$/;
const RESERVED = ["normal", "versions", "ver"];

function validate(list) {
  const seen = new Set();
  for (const v of list) {
    if (!ID_RE.test(v.id || "") || RESERVED.includes(v.id)) console.error(`[версии] id «${v.id}»: нужна латиница и цифры без пробелов (2–25 символов), не «${RESERVED.join("», «")}»`);
    if (seen.has(v.id)) console.error(`[версии] id «${v.id}» указан дважды`);
    seen.add(v.id);
    if (!v.legacy && !v.palette && v.css !== "own") console.warn(`[версии] «${v.id}»: нет palette, тема не будет создана`);
    if (!v.button.html && !v.button.emoji) console.warn(`[версии] «${v.id}»: у кнопки нет ни emoji, ни html`);
  }
}

export const versionList = VERSIONS.map(normalize);
validate(versionList);
installThemes(versionList);   // тема для версий без своего css

const byId = new Map(versionList.map((v) => [v.id, v]));
export const getVersion = (id) => byId.get(id) || null;
export const parseVer = (s) => (byId.has(s) ? s : "");   // безопасно разобрать ?v=…

// ───── Данные версии у персонажа ─────
const hasFilled = (v) => !!v && Object.values(v).some((x) => typeof x === "string" && x.trim());

// Сырые данные версии из документа персонажа (или undefined)
export function dataOf(c, id) {
  const v = byId.get(id);
  if (!v) return undefined;
  return v.legacy ? c[id] : (c.versions || {})[id];
}
export const hasVersion = (c, id) => hasFilled(dataOf(c, id));
export const versionsOf = (c) => versionList.filter((v) => hasVersion(c, v.id)).map((v) => v.id);   // какие версии у бога заполнены

// Поля нужной версии. Если у версии нет своего имени, аватарки или артов — берём обычные.
export function versionOf(c, kind) {
  const base = { name: c.name || "", title: c.title || "", quote: c.quote || "", avatar: c.avatar || "", arts: c.arts || "", anketa: c.anketa || "" };
  const v = kind && hasVersion(c, kind) ? dataOf(c, kind) : null;
  if (!v) return base;
  return {
    name: v.name || base.name, title: v.title || "", quote: v.quote || "",
    avatar: v.avatar || base.avatar, arts: v.arts || base.arts,
    anketa: v.anketa || ""
  };
}

// Куда писать версию в updateDoc: legacy — в поле infected, новые — в versions.<id>
export const fieldKey = (id) => (byId.get(id).legacy ? id : "versions." + id);
// Куда писать анкету версии при одобрении заявки
export const anketaKey = (id) => fieldKey(id) + ".anketa";

// ───── Записи (лор, доп. сведения, отношения) ─────
export function entryVer(e) {                       // к какой версии относится запись
  if (e.ver && byId.has(e.ver)) return e.ver;
  for (const v of versionList) if (v.legacy && e[v.id]) return v.id;
  return "";
}
export function entryFlag(id) {                     // метка, которую нужно положить в новую запись версии
  if (!id) return {};
  return byId.get(id).legacy ? { [id]: true } : { ver: id };
}

// ───── Кому что можно ─────
export function appliesTo(v, charId) {
  return v.appliesTo === "all" || v.appliesTo.includes(charId);
}
export const versionsFor = (charId) => versionList.filter((v) => appliesTo(v, charId));   // какие версии вообще можно завести у персонажа

// Версия, которая у этого персонажа включена всегда (forced: true в реестре), либо "" если такой нет или она ещё не заполнена
export function forcedOf(c, charId) {
  for (const v of versionList) if (v.forced && appliesTo(v, charId) && hasVersion(c, v.id)) return v.id;
  return "";
}

// Правит версию админ Premium, а также те, кто записан в поле editors.uidsField у этого бога (если оно указано в реестре)
export function canEditVersion(v, me, c) {
  if (me.isPremium) return true;
  const f = v.editors.uidsField;
  // Только массив: правила базы проверяют «uid in список», строку с тем же UID они не примут
  return !!(f && me.isMember && c && Array.isArray(c[f]) && c[f].includes(me.user.uid));
}

// ───── Оформление страниц ─────
export const decorRow = versionList.map((v) => v.decor.row).join("");       // украшения в строку/карточку списка
export const decorCorner = versionList.map((v) => v.decor.corner).join("");  // украшения в угол записи

// Строка или карточка в списке: включаем класс версии (максимум один) и общий ver-on
export function setThemeClass(el, kind) {
  for (const v of versionList) el.classList.toggle(v.cls, v.id === kind);
  el.classList.toggle("ver-on", !!kind);
}
// Страница персонажа: класс версии на #page и на <body>
export function applyPageTheme(pageEl, kind) {
  for (const v of versionList) {
    pageEl.classList.toggle(v.cls, v.id === kind);
    document.body.classList.toggle(v.cls + "-page", v.id === kind);
  }
  document.body.classList.toggle("ver-page", !!kind);   // общий признак «открыта версия» (по нему, например, прячется зимний снег)
}
// Редактор записи версии (лор, отношения, доп. сведения, анкета): та же тема и фон, что на странице персонажа,
// чтобы при выборе цвета текста было видно, как он будет читаться. kind "" — обычная версия, ничего не меняем.
export function applyEditorTheme(kind) {
  const v = byId.get(kind);
  if (!v) return;
  document.body.classList.add(v.cls + "-page", "ver-edit", "ver-page");
  if (v.mount) v.mount();
}
// Подключить фоновые украшения всех версий, которые есть у персонажа (трещины, пламя…)
export function mountVersionFx(c) {
  for (const id of versionsOf(c)) {
    const v = byId.get(id);
    if (v.mount) v.mount();
  }
}

// Вспышка при переключении. kind — та версия, которую включают (или выключают): цвет вспышки её.
export function flash(kind = "") {
  let f = document.getElementById("flash");
  if (!f) { f = document.createElement("div"); f.id = "flash"; document.body.append(f); }
  for (const v of versionList) f.classList.toggle(v.cls, v.id === kind);
  f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");
}

// ───── Кнопки ─────
const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

// Одна кнопка-переключатель версии. Кликают все посетители: это просто выбор версии, в базу ничего не пишется.
export function createVersionButton(v, { on = false, locked = false, onChange } = {}) {
  const b = v.button;
  const el = document.createElement("button");
  el.type = "button";
  el.className = "ver-btn" + (b.className ? " " + b.className : "") + (b.emoji && !b.html ? " ver-btn-emoji" : "") + (on ? " on" : "") + (locked ? " locked" : "");
  el.style.setProperty("--vb", b.color);
  el.innerHTML = b.html || `<span class="halo"></span><span class="ver-face">${escapeHtml(b.emoji || "✦")}</span>`;
  const paint = (state) => {
    el.classList.toggle("on", state);
    el.setAttribute("aria-pressed", String(state));
    el.title = locked ? (v.texts.hintLocked || v.texts.hintOn) : state ? v.texts.hintOn : v.texts.hintOff;
  };
  paint(on);
  el.paint = paint;
  el.onclick = (e) => {
    e.preventDefault(); e.stopPropagation();
    if (locked) {   // кнопка заперта: только трясётся, ничего не меняется
      el.classList.remove("deny"); void el.offsetWidth; el.classList.add("deny");
      return;
    }
    const next = !el.classList.contains("on");
    paint(next);
    if (onChange) onChange(next);
  };
  return el;
}

// Переключатель версий бога: по кнопке на каждую существующую версию.
// Включена может быть только одна: нажали вторую — первая гаснет; нажали включённую — вернулась обычная.
// onChange(kind): "" (обычная) или id версии. Если у бога нет ни одной версии — вернёт null.
export function createVersionSwitch({ c, current = "", forced = "", onChange }) {
  const kinds = versionsOf(c);
  if (!kinds.length) return null;

  const box = document.createElement("span");
  box.className = "ver-switch";

  // Версия включена навсегда: одна «запертая» кнопка, вернуться нельзя
  if (forced && byId.has(forced)) {
    box.append(createVersionButton(byId.get(forced), { on: true, locked: true }));
    return box;
  }

  const btns = {};
  for (const k of kinds) {
    btns[k] = createVersionButton(byId.get(k), {
      on: current === k,
      onChange: (on) => {
        const next = on ? k : "";
        for (const x of kinds) btns[x].paint(x === next);
        if (onChange) onChange(next);
      }
    });
    box.append(btns[k]);
  }
  return box;
}

// Искры над сгорающими блоками
function burnEmbers(els) {
  for (const e of els) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const n = Math.min(16, 4 + Math.round(r.width / 40));
    for (let i = 0; i < n; i++) {
      const b = document.createElement("b");
      b.className = "cinder";
      b.style.cssText = `left:${r.left + Math.random() * r.width}px;top:${r.top + Math.random() * r.height}px;` +
        `--dx:${Math.round(Math.random() * 60 - 30)}px;--d:${(0.7 + Math.random() * 0.8).toFixed(2)}s;--dl:${(Math.random() * 0.4).toFixed(2)}s`;
      document.body.append(b);
      setTimeout(() => b.remove(), 1600);
    }
  }
}

// Смена версии с анимацией. els — что меняем, from/to — версия до и после,
// apply — async-функция, которая подставляет новое содержимое (пока блоки невидимы).
export async function swapView(els, from, to, apply) {
  const fx = byId.get(to)?.swapFx || byId.get(from)?.swapFx;   // Слияние включают или выключают — горим
  const out = fx ? fx.out : "out";
  els.forEach((e) => e.classList.add("swap", out));
  if (fx) burnEmbers(els);
  await sleep(fx ? fx.ms : 200);
  await apply();
  els.forEach((e) => {
    e.classList.remove(out);
    if (fx) { e.classList.add(fx.in); setTimeout(() => e.classList.remove(fx.in), 1000); }
  });
}

// ───── Эффекты без кнопки (Хаос…) ─────
export function runAnketaEffects(charId, root) {
  for (const e of EFFECTS) {
    if (e.anketa && e.appliesTo.includes(charId)) e.anketa(root);
  }
}
