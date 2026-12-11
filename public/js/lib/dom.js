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

// Корона у админов, плюс фиолетовая звёздочка справа внизу у админов Premium
export function addRoleBadge(ava, role) {
  if (!ava || (role !== "admin" && role !== "admin_premium")) return ava;
  ava.classList.add("has-role");
  const crown = document.createElement("span");
  crown.className = "role-crown";
  crown.title = role === "admin_premium" ? "Админ Premium" : "Админ";
  crown.innerHTML = CROWN_SVG;
  ava.append(crown);
  if (role === "admin_premium") {
    const star = document.createElement("span");
    star.className = "role-star";
    star.innerHTML = STAR_SVG;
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