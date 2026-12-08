// Окно «кто лайкнул / дизлайкнул»: две вкладки, список персонажей, подгрузка по кнопке.
import { el } from "../../../js/lib/dom.js";
import { charById } from "../characters.js";
import { navigate } from "../router.js";
import { fetchReactors } from "../reactions.js";
import { avatarEl } from "./avatar.js";
import { openModal } from "./modal.js";

// post нужен для чисел на вкладках; startType = "like" | "dislike"
export function openReactorsModal(post, startType = "like") {
  const { body, close } = openModal("Реакции на пост");
  const tabs = el("div", "soc-tabs");
  const listBox = el("div", "soc-reactors");
  const note = el("div", "soc-note");
  const moreWrap = el("div", "soc-more-wrap");
  const more = el("button", "soc-btn", "Показать ещё");
  more.type = "button";
  moreWrap.append(more);
  body.append(tabs, listBox, note, moreWrap);

  const tabBtns = {};
  [["like", "👍"], ["dislike", "👎"]].forEach(([type, icon]) => {
    const b = el("button", "soc-tab");
    b.type = "button";
    b.onclick = () => show(type);
    tabs.append(b);
    tabBtns[type] = { b, icon };
  });
  const drawTabs = () => {
    tabBtns.like.b.textContent = tabBtns.like.icon + " " + (post.likes || 0);
    tabBtns.dislike.b.textContent = tabBtns.dislike.icon + " " + (post.dislikes || 0);
  };

  let type = startType;
  let last = null;
  let token = 0;       // чтобы ответ с прошлой вкладки не попал в список новой

  function row(item) {
    const c = charById(item.charId);
    const who = c || { name: "Персонаж удалён или в архиве", avatar: "" };
    const b = el("button", "soc-char");
    b.type = "button";
    b.append(avatarEl(who), el("span", "who", who.name));
    if (c) b.onclick = () => { close(); navigate("profile", { char: c.id }); };
    else b.disabled = true;
    return b;
  }

  async function load() {
    const my = token;
    more.disabled = true;
    note.textContent = "Загружаю…";
    try {
      const r = await fetchReactors(post.id, type, last);
      if (my !== token) return;
      if (r.last) last = r.last;
      r.items.forEach((i) => listBox.append(row(i)));
      note.textContent = listBox.children.length ? "" : (type === "like" ? "Лайков пока нет." : "Дизлайков пока нет.");
      moreWrap.classList.toggle("hidden", r.done);
    } catch (e) {
      console.error(e);
      if (my === token) note.textContent = "Не удалось загрузить: " + (e.code || e.message);
    }
    more.disabled = false;
  }

  function show(t) {
    type = t;
    token++;
    last = null;
    listBox.textContent = "";
    moreWrap.classList.add("hidden");
    drawTabs();
    Object.entries(tabBtns).forEach(([k, v]) => v.b.classList.toggle("active", k === t));
    load();
  }

  more.onclick = load;
  show(startType);
}
