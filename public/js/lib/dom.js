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

// Аватарка-кружок: картинка, если есть ссылка https://, иначе первая буква имени
export function avatarCircle(src, name, cls = "owner-ava") {
  const ava = el("span", cls);
  if (src && src.startsWith("https://")) {
    const img = document.createElement("img");
    img.src = src; img.alt = "";
    ava.append(img);
  } else {
    ava.textContent = (name || "?")[0].toUpperCase();
  }
  return ava;
}
