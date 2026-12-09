// Аватарка персонажа: картинка, а если её нет (или не грузится), кружок с первой буквой имени.
import { el } from "../../../js/lib/dom.js";
import { track, isOnline } from "../presence.js";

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

// Аватарка с зелёной светящейся точкой «в сети» (точка только у персонажей с владельцами)
export function avatarOnline(char, big = false) {
  const wrap = el("span", "soc-ava-wrap" + (big ? " big" : ""));
  wrap.append(avatarEl(char, big));
  if (char && char.ownerUids) {
    const dot = el("i", "soc-dot");
    track(dot, (d) => d.classList.toggle("on", isOnline(char)));
    wrap.append(dot);
  }
  return wrap;
}