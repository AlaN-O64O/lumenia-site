// Список шрифтов для редактора анкет.
// id: короткое имя без пробелов, name: название в Google Fonts.
// axis: какие начертания подключить (оставь "", если нужен только обычный).
export const FONTS = [
  { id: "cormorant",   name: "Cormorant Garamond", axis: ":ital,wght@0,400;0,700;1,400" },
  { id: "playfair",    name: "Playfair Display",   axis: ":ital,wght@0,400;0,700;1,400" },
  { id: "lora",        name: "Lora",               axis: ":ital,wght@0,400;0,700;1,400" },
  { id: "philosopher", name: "Philosopher",        axis: ":ital,wght@0,400;0,700;1,400" },
  { id: "oswald",      name: "Oswald",             axis: "" },
  { id: "comfortaa",   name: "Comfortaa",          axis: "" },
  { id: "yeseva",      name: "Yeseva One",         axis: "" },
  { id: "ruslan",      name: "Ruslan Display",     axis: "" },
  { id: "marck",       name: "Marck Script",       axis: "" },
  { id: "caveat",      name: "Caveat",             axis: "" },
  { id: "badscript",   name: "Bad Script",         axis: "" },
  { id: "amatic",      name: "Amatic SC",          axis: "" }
];

export function loadFonts() {
  const families = FONTS
    .map((f) => "family=" + f.name.replace(/ /g, "+") + f.axis)
    .join("&");
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "https://fonts.googleapis.com/css2?" + families + "&display=swap";
  document.head.append(link);

  const css = FONTS.map((f) => `
    .ql-font-${f.id} { font-family: "${f.name}", serif; }
    .ql-snow .ql-picker.ql-font .ql-picker-label[data-value="${f.id}"]::before,
    .ql-snow .ql-picker.ql-font .ql-picker-item[data-value="${f.id}"]::before {
      content: "${f.name}"; font-family: "${f.name}", serif;
    }`).join("");
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
}