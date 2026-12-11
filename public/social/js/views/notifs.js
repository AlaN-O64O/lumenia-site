// Список уведомлений (?view=notifs) и один пост (?view=post&id=ID).
import { el } from "../../../js/lib/dom.js";
import { charById } from "../characters.js";
import { ctx, currentChar, mineChars, setCurrent } from "../state.js";
import { navigate } from "../router.js";
import { avatarEl } from "../ui/avatar.js";
import { timeAgo } from "../ui/time.js";
import { createPostList } from "../ui/post-list.js";
import { fetchByIds } from "../posts.js";
import * as api from "../notifs.js";

const TEXT = {
  like: "лайкнул(а) пост", dislike: "дизлайкнул(а) пост", comment: "прокомментировал(а) пост",
  reply: "ответил(а) на комментарий", repost: "сделал(а) репост", follow: "подписался(ась)", mention: "упомянул(а) тебя",
  dmreq: "хочет написать тебе (заявка на чат)", dmok: "принял(а) заявку на чат"
};
const button = (cls, text, onclick) => { const b = el("button", cls, text); b.type = "button"; b.onclick = onclick; return b; };

export function renderNotifs(host) {
  let all = [];
  const top = el("div", "soc-feed-top");
  top.append(el("h2", "", "Уведомления"), button("soc-btn", "Прочитать всё", () => api.markAll(all)));
  const list = el("div", "soc-card");
  host.append(top, list);
  return api.watchNotifs((v) => {
    all = v;
    list.textContent = "";
    if (!v.length) list.append(el("p", "soc-muted", "Пока тихо."));
    v.forEach((n) => {
      const actor = charById(n.actorChar) || { name: "Персонаж удалён", avatar: "" };
      const row = el("div", "soc-char-wrap");
      const open = button("soc-chat-row", "", () => {
        api.markNotif(n.id);
        if (n.postId) navigate("post", { id: n.postId });
        else if (n.type === "dmreq" || n.type === "dmok") {
          if (mineChars().some((c) => c.id === n.forChar)) setCurrent(n.forChar);
          navigate("chats", { with: n.actorChar, me: n.forChar });
        } else navigate("profile", { char: n.actorChar });
      });
      const body = el("span", "soc-chat-text");
      body.append(
        el(n.read ? "span" : "b", "", actor.name + " " + (TEXT[n.type] || "")),
        el("span", "soc-muted", "для: " + (charById(n.forChar)?.name || "персонажа") + " · " + timeAgo(n.createdAt)));
      if (n.text) body.append(el("span", "soc-muted", n.text));
      open.append(avatarEl(actor), body);
      if (!n.read) open.append(el("span", "soc-unread"));
      row.append(open, button("soc-post-del", "✕", () => api.removeNotif(n.id)));
      list.append(row);
    });
  });
}

export function renderPost(host, { params, isStale }) {
  createPostList(host, {
    me: ctx.me, char: currentChar(), isStale, emptyText: "Пост удалён.",
    fetchPage: async () => ({ posts: [...(await fetchByIds([params.id || "-"])).values()], last: null, done: true })
  });
}
