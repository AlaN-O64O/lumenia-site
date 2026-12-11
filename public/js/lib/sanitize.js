// Пропускаем только безопасное оформление. DOMPurify подключается на странице.
const okColor = (v) => /^[#a-z0-9(),.\s%]+$/i.test(v);

// Белый список: только то, что умеет редактор Quill (и немного обычной разметки для старых текстов).
// Всё остальное вырезается. Без списка DOMPurify пропускает <style>, <form>, <input>, <svg>…
// — через них в анкету можно встроить поддельное окно «войдите снова» или перекрасить весь сайт.
const PURIFY = {
  ALLOWED_TAGS: [
    "p", "br", "span", "div", "strong", "b", "em", "i", "u", "s", "strike", "sub", "sup", "small",
    "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre", "code", "hr",
    "ol", "ul", "li", "a", "img",
    "table", "thead", "tbody", "tr", "th", "td"
  ],
  // без id и name: чужой текст не сможет «подменить» элементы страницы с теми же id
  ALLOWED_ATTR: ["href", "src", "alt", "title", "class", "style", "target", "rel", "data-list", "width", "height", "colspan", "rowspan"],
  ALLOW_DATA_ATTR: false
};

DOMPurify.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName === "IMG") {
    const src = node.getAttribute("src") || "";
    if (!src.startsWith("https://")) node.removeAttribute("src");
  }
  if (node.tagName === "A") {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer");
  }
  if (node.hasAttribute && node.hasAttribute("class")) {
    const keep = node.getAttribute("class").split(/\s+/).filter((c) => c.startsWith("ql-"));
    if (keep.length) node.setAttribute("class", keep.join(" "));
    else node.removeAttribute("class");
  }
  if (node.hasAttribute && node.hasAttribute("style")) {
    const keep = [];
    for (const rule of node.getAttribute("style").split(";")) {
      const i = rule.indexOf(":");
      if (i < 0) continue;
      const prop = rule.slice(0, i).trim().toLowerCase();
      const val = rule.slice(i + 1).trim();
      if ((prop === "color" || prop === "background-color") && okColor(val)) {
        keep.push(prop + ": " + val);
      }
    }
    if (keep.length) node.setAttribute("style", keep.join("; "));
    else node.removeAttribute("style");
  }
});

// Защита от «зальго» и мусора (можно менять числа под себя)
const MARKS = /(\p{M}{3})\p{M}+/gu;                 // не больше 3 надстрочных значков подряд
const BIDI = /[\u202A-\u202E\u2066-\u2069]/g;       // символы, переворачивающие текст
const BLANKS = /(?:<p><br><\/p>){4,}/g;             // не больше 3 пустых строк подряд

export function cleanHtml(html) {
  let s = DOMPurify.sanitize(html || "", PURIFY);
  s = s.replace(BIDI, "")
       .replace(MARKS, "$1")
       .replace(BLANKS, "<p><br></p><p><br></p><p><br></p>");
  return s;
}