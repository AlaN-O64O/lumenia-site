// Левое меню: свои персонажи сверху (клик = переключиться), ниже все остальные (клик = открыть профиль).
import { el } from "../../../js/lib/dom.js";
import { avatarEl, avatarOnline } from "./avatar.js";

export function createSidebar(host, { getMine, getAll, getCurrentId, onPickMine, onPickOther }) {
  let filter = "";

  const search = el("input", "soc-search");
  search.type = "search";
  search.placeholder = "Найти персонажа…";
  const list = el("div", "soc-list");
  host.append(search, list);
  search.addEventListener("input", () => { filter = search.value.trim().toLowerCase(); draw(); });

  function row(c, isMine) {
    const b = el("button", "soc-char" + (isMine && c.id === getCurrentId() ? " current" : ""));
    b.type = "button";
    const who = el("span", "who");
    who.append(el("span", "n", c.name));
    if (c.title) who.append(el("span", "t", c.title));
    b.append(avatarOnline(c), who);
    b.onclick = () => (isMine ? onPickMine(c.id) : onPickOther(c.id));
    if (!isMine || c.id === getCurrentId()) return b;
    // свой другой персонаж: клик по имени переключает, кнопка 👤 открывает его профиль
    const wrap = el("div", "soc-char-wrap");
    const view = el("button", "soc-btn", "👤");
    view.type = "button";
    view.title = "Открыть профиль";
    view.onclick = () => onPickOther(c.id);
    wrap.append(b, view);
    return wrap;
  }

  function section(title, items, isMine) {
    if (!items.length) return;
    list.append(el("h3", "", title));
    items.forEach((c) => list.append(row(c, isMine)));
  }

  function draw() {
    list.textContent = "";
    const match = (c) => !filter || c.name.toLowerCase().includes(filter);
    const mineAll = getMine();
    const mineIds = new Set(mineAll.map((c) => c.id));
    const mine = mineAll.filter(match);
    const others = getAll().filter((c) => !mineIds.has(c.id)).filter(match);
    section("Мои персонажи", mine, true);
    section("Все персонажи", others, false);
    if (!mine.length && !others.length) list.append(el("p", "soc-empty", "Никого не нашлось"));
  }

  draw();
  return { refresh: draw };
}
