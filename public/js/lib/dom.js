// Мелкие помощники для работы со страницей. Раньше каждая страница объявляла их заново.
// Файл намеренно ничего не импортирует: его берут и страницы без DOMPurify (список богов, профиль, мир).

export const $ = (id) => document.getElementById(id);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// el("div", "класс", "текст") — быстро создать элемент (текст вставляется как текст, не как HTML)
export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined && text !== null && text !== "") e.textContent = text;
  return e;
}

// Дата и время по-русски: «5 декабря 2026 г., 19:05». На входе Firestore Timestamp.
export const fmt = (t) => t && t.toDate
  ? t.toDate().toLocaleString("ru-RU",
      { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })
  : "";

const CROWN_SVG =
  '<svg viewBox="0 0 24 18" aria-hidden="true"><path d="M2.5 15.5 1.2 4.8l6 5L12 1.8l4.8 8 6-5-1.3 10.7z" ' +
  'fill="#ffc933" stroke="#a36a00" stroke-width="1.2" stroke-linejoin="round"/>' +
  '<rect x="2.5" y="14" width="19" height="3" rx="1" fill="#e39f00" stroke="#a36a00" stroke-width="1"/>' +
  '<circle cx="12" cy="1.8" r="1.6" fill="#fff3b0" stroke="#a36a00" stroke-width=".8"/>' +
  '<circle cx="1.2" cy="4.8" r="1.4" fill="#fff3b0" stroke="#a36a00" stroke-width=".8"/>' +
  '<circle cx="22.8" cy="4.8" r="1.4" fill="#fff3b0" stroke="#a36a00" stroke-width=".8"/></svg>';
const STAR_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.6 7.1.7-5.4 4.8 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.3l7.1-.7z" ' +
  'fill="#a855f7" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';

// ❄ Зимние замены (когда в js/core/season.js включена зима): новогодний колпак и ледяная снежинка.
// Колпак в той же рамке 24×18, что и корона, чтобы садился на аватарку так же.
const HAT_SVG =
  '<svg viewBox="0 0 24 18" aria-hidden="true">' +
  '<path d="M3.2 13.6C4 8.4 7.6 3.4 13.4 2.3c3.6-.7 6.6.9 7.5 3.9.3 1-.4 1.5-1.1 1-1.3-.9-2.6-.7-3.3.5' +
  '-.6 1.2-.2 3.4 1.6 5.9z" fill="#d7263d" stroke="#7a0f1e" stroke-width="1" stroke-linejoin="round"/>' +
  '<path d="M13.4 2.3c3.6-.7 6.6.9 7.5 3.9.3 1-.4 1.5-1.1 1-1.3-.9-2.6-.7-3.3.5-.6 1.2-.2 3.4 1.6 5.9h-3.4' +
  'c-1.3-2.6-1.6-5.2-.9-7.4.5-1.6 1.4-2.8 2.4-3.4" fill="#a3142b"/>' +
  '<path d="M6 11.2c1-3.6 3.4-6.6 6.6-7.8" fill="none" stroke="#ff7a8a" stroke-width=".9" stroke-linecap="round" opacity=".7"/>' +
  '<rect x="1.6" y="12.6" width="20.2" height="4.6" rx="2.3" fill="#fbfdff" stroke="#9fb3cc" stroke-width=".9"/>' +
  '<path d="M4 14.2h.01M7 15.4h.01M10.2 14.1h.01M13.4 15.5h.01M16.6 14.2h.01M19.4 15.3h.01" ' +
  'stroke="#d5e2f1" stroke-width="1.3" stroke-linecap="round"/>' +
  '<circle cx="20.6" cy="8.1" r="2.5" fill="#fbfdff" stroke="#9fb3cc" stroke-width=".9"/>' +
  '<circle cx="19.9" cy="7.4" r=".8" fill="#fff"/></svg>';
const FLAKE_ARM = '<path d="M12 12V2.6M9.6 4.9 12 7.3l2.4-2.4M10.3 8.6 12 10.3l1.7-1.7"/>';
const FLAKE_ARMS = [0, 60, 120, 180, 240, 300]
  .map((a) => '<g transform="rotate(' + a + ' 12 12)">' + FLAKE_ARM + "</g>").join("");
const SNOWFLAKE_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
  '<g stroke="#fff" stroke-width="3.6">' + FLAKE_ARMS + "</g>" +
  '<g stroke="#5aa9ff" stroke-width="1.7">' + FLAKE_ARMS + "</g>" +
  '<circle cx="12" cy="12" r="1.9" fill="#e9f5ff" stroke="#5aa9ff" stroke-width="1.1"/></svg>';
const isWinter = () => document.documentElement.classList.contains("winter");

// Корона у админов, плюс фиолетовая звёздочка справа внизу у админов Premium (зимой — колпак и снежинка)
export function addRoleBadge(ava, role) {
  if (!ava || (role !== "admin" && role !== "admin_premium")) return ava;
  const winter = isWinter();
  ava.classList.add("has-role");
  const crown = document.createElement("span");
  crown.className = "role-crown" + (winter ? " role-hat" : "");
  crown.title = role === "admin_premium" ? "Админ Premium" : "Админ";
  crown.innerHTML = winter ? HAT_SVG : CROWN_SVG;
  ava.append(crown);
  if (role === "admin_premium") {
    const star = document.createElement("span");
    star.className = "role-star" + (winter ? " role-flake" : "");
    star.innerHTML = winter ? SNOWFLAKE_SVG : STAR_SVG;
    ava.append(star);
  }
  return ava;
}

// ★ Базовая аватарка участника (у кого своя не загружена). Картинку кладёт автор сайта в public/img/.
// Путь от корня сайта, чтобы работал и на страницах в edit/, и в social/. Нет файла — показываем букву ника.
export const DEFAULT_AVATAR = "/img/default-avatar.png";

// Заполняет кружок аватарки участника: своя картинка → базовая → первая буква ника
export function fillAvatar(box, src, name) {
  box.textContent = "";
  const img = document.createElement("img");
  img.alt = "";
  // меняем только картинку на букву: значок роли рядом мог уже появиться
  const letter = () => img.replaceWith((name || "?")[0].toUpperCase());
  if (src && src.startsWith("https://")) {
    img.src = src;
  } else {
    img.src = DEFAULT_AVATAR;
    img.onerror = letter;
  }
  box.append(img);
  return box;
}

// Аватарка-кружок участника (см. fillAvatar) со значком роли
export function userAvatar(src, name, cls = "owner-ava", role) {
  return addRoleBadge(fillAvatar(el("span", cls), src, name), role);
}

// Аватарка-кружок персонажа: картинка, если есть ссылка https://, иначе первая буква имени
export function avatarCircle(src, name, cls = "owner-ava", role) {
  const ava = el("span", cls);
  if (src && src.startsWith("https://")) {
    const img = document.createElement("img");
    img.src = src; img.alt = "";
    ava.append(img);
  } else {
    ava.textContent = (name || "?")[0].toUpperCase();
  }
  return addRoleBadge(ava, role);
}