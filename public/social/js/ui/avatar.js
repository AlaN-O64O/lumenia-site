// Аватарка персонажа: картинка, а если её нет (или не грузится), кружок с первой буквой имени.
import { el } from "../../../js/lib/dom.js";

export function avatarEl(char, big = false) {
  const cls = "soc-ava" + (big ? " big" : "");
  const letter = () => el("span", cls, ((char && char.name) || "?").trim().charAt(0).toUpperCase());
  if (char && char.avatar) {
    const img = document.createElement("img");
    img.className = cls;
    img.src = char.avatar;
    img.alt = "";
    img.loading = "lazy";
    img.onerror = () => img.replaceWith(letter());
    return img;
  }
  return letter();
}
