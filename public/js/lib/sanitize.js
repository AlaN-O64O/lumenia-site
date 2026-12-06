// Пропускаем только безопасное оформление. DOMPurify подключается на странице.
const okColor = (v) => /^[#a-z0-9(),.\s%]+$/i.test(v);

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
  let s = DOMPurify.sanitize(html || "");
  s = s.replace(BIDI, "")
       .replace(MARKS, "$1")
       .replace(BLANKS, "<p><br></p><p><br></p><p><br></p>");
  return s;
}