// Профиль персонажа: шапка (аватарка, имя, титул, описание, числа) и две вкладки: «Репосты» (слева) и «Посты» (справа).
// Открывается по ?view=profile&char=ID, без char показывает текущего персонажа.
// Подписки, чёрный список и кнопка «Написать» появятся на этапах 4 и 5.
import { el } from "../../../js/lib/dom.js";
import { charById } from "../characters.js";
import { ctx, currentChar, mineChars } from "../state.js";
import { avatarEl } from "../ui/avatar.js";
import { createPostList } from "../ui/post-list.js";
import { openProfileEditor } from "../ui/profile-editor.js";
import { fetchProfilePosts } from "../posts.js";
import { fetchStats } from "../profiles.js";

export function renderProfile(host, { params, isStale }) {
  const c = params.char ? charById(params.char) : currentChar();
  if (!c) {
    const card = el("div", "soc-card");
    card.append(el("h2", "", "Профиль"));
    card.append(el("p", "soc-muted", params.char
      ? "Такой персонаж не найден (возможно, он в архиве)."
      : "У вас пока нет персонажей."));
    host.append(card);
    return;
  }
  const me = ctx.me;
  const actor = currentChar();               // от чьего лица смотрим (реакции, комментарии, репосты)
  const own = mineChars().some((m) => m.id === c.id);

  // ---- Шапка ----
  const card = el("div", "soc-card soc-profile");
  const head = el("div", "soc-profile-head");
  const info = el("div", "soc-profile-info");
  info.append(el("h2", "", c.name));
  if (c.title) info.append(el("div", "soc-muted", c.title));
  head.append(avatarEl(c, true), info);
  card.append(head);
  if (c.bio) card.append(el("p", "soc-bio", c.bio));

  const stats = el("div", "soc-stats");
  const postsNum = el("b", "", "…");
  const likesNum = el("b", "", "…");
  const stat = (num, label) => { const s = el("div", "soc-stat"); s.append(num, el("span", "soc-muted", label)); return s; };
  stats.append(stat(postsNum, "постов"), stat(likesNum, "лайков получено"));
  card.append(stats);
  fetchStats(c.id).then((r) => {
    if (isStale()) return;
    postsNum.textContent = r.posts === null ? "?" : String(r.posts);
    likesNum.textContent = r.likes === null ? "?" : String(r.likes);
  });

  if (own) {
    const edit = el("button", "soc-btn", "Изменить аватарку и описание");
    edit.type = "button";
    edit.onclick = () => openProfileEditor(c, me);
    card.append(edit);
  }
  host.append(card);

  // ---- Вкладки: слева «Репосты», справа «Посты» ----
  const tabs = el("div", "soc-tabs soc-profile-tabs");
  const listBox = el("div");
  host.append(tabs, listBox);
  const tabBtn = {};
  [["reposts", "Репосты"], ["posts", "Посты"]].forEach(([key, label]) => {
    const b = el("button", "soc-tab", label);
    b.type = "button";
    b.onclick = () => show(key);
    tabs.append(b);
    tabBtn[key] = b;
  });

  let token = 0;
  function show(key) {
    const my = ++token;
    Object.entries(tabBtn).forEach(([k, b]) => b.classList.toggle("active", k === key));
    listBox.textContent = "";
    const isRepost = key === "reposts";
    createPostList(listBox, {
      me, char: actor,
      fetchPage: (after) => fetchProfilePosts(c.id, isRepost, after),
      isStale: () => isStale() || my !== token,
      emptyText: isRepost ? "Репостов пока нет." : "Постов пока нет.",
      // новый репост текущего персонажа виден сразу, если смотрим его профиль на вкладке «Репосты»
      canPrepend: (np) => isRepost && np.charId === c.id
    });
  }
  show("posts");
}
