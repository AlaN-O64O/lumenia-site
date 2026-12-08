// Карточка одного поста. Весь текст выводится через textContent (безопасно от вставки HTML).
// На следующих этапах сюда добавятся кнопки лайков, комментариев и репоста.
import { el, fmt } from "../../../js/lib/dom.js";
import { charById } from "../characters.js";
import { navigate } from "../router.js";
import { avatarEl } from "./avatar.js";
import { timeAgo } from "./time.js";

const isHttps = (u) => typeof u === "string" && u.startsWith("https://");

// opts = { me, onDelete(post, cardElement) }
export function postCard(post, { me, onDelete }) {
  const c = charById(post.charId);                      // null, если персонаж удалён или в архиве
  const who = c || { name: post.charName || "Без имени", avatar: "" };
  const card = el("article", "soc-post soc-card");

  // Шапка: аватарка, имя, время, кнопка удаления
  const head = el("div", "soc-post-head");
  const ava = avatarEl(who);
  const names = el("div", "soc-post-who");
  if (c) {
    const open = () => navigate("profile", { char: c.id });
    const avaBtn = el("button", "soc-linkbtn");
    avaBtn.type = "button";
    avaBtn.append(ava);
    avaBtn.onclick = open;
    head.append(avaBtn);
    const nameBtn = el("button", "soc-linkbtn soc-post-name", who.name);
    nameBtn.type = "button";
    nameBtn.onclick = open;
    names.append(nameBtn);
  } else {
    head.append(ava);
    names.append(el("span", "soc-post-name", who.name));
    names.append(el("span", "soc-tag", "персонаж удалён или в архиве"));
  }
  const time = el("span", "soc-muted soc-post-time", timeAgo(post.createdAt));
  time.title = fmt(post.createdAt);
  names.append(time);
  head.append(names);

  if (me.isAdmin || post.ownerUid === me.uid) {
    const del = el("button", "soc-post-del", "✕");
    del.type = "button";
    del.title = "Удалить пост";
    del.onclick = () => onDelete(post, card);
    head.append(del);
  }
  card.append(head);

  // Текст
  if (post.text) card.append(el("p", "soc-post-text", post.text));

  // Картинки (только https-ссылки; правила базы пускают лишь Cloudinary)
  const imgs = (Array.isArray(post.images) ? post.images : []).filter(isHttps);
  if (imgs.length) {
    const grid = el("div", "soc-post-imgs n" + (imgs.length === 1 ? "1" : "n"));
    imgs.forEach((u) => {
      const a = el("a");
      a.href = u;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      const im = document.createElement("img");
      im.src = u;
      im.alt = "";
      im.loading = "lazy";
      a.append(im);
      grid.append(a);
    });
    card.append(grid);
  }

  if (post.isRepost) card.append(el("p", "soc-muted", "Репост (отображение появится на этапе 3)"));
  return card;
}
