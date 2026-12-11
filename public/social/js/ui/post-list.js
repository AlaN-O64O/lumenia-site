// Общий список постов с кнопкой «Показать ещё»: им пользуются лента и профиль.
// Для каждой страницы одним махом подтягивает: мои реакции и оригиналы репостов.
import { el } from "../../../js/lib/dom.js";
import { postCard } from "./post-card.js";
import { fetchByIds, deletePost } from "../posts.js";
import { fetchMyReactions } from "../reactions.js";

// opts = { me, char, fetchPage(after), emptyText, isStale(), canPrepend(новыйРепост) }
export function createPostList(host, { me, char, fetchPage, emptyText, isStale, canPrepend, getHidden }) {
  const list = el("div", "soc-feed-list");
  const note = el("div", "soc-note");
  const moreWrap = el("div", "soc-more-wrap hidden");
  const more = el("button", "soc-btn", "Показать ещё");
  more.type = "button";
  moreWrap.append(more);
  host.append(list, note, moreWrap);

  let last = null;
  let loading = false;

  function onDelete(post, cardEl) {
    const q = post.ownerUid === me.uid ? "Удалить этот пост?" : "Удалить пост другого участника (ты админ)?";
    if (!confirm(q)) return;
    deletePost(post)
      .then(() => { cardEl.remove(); if (!list.children.length) note.textContent = emptyText; })
      .catch((e) => { console.error(e); alert("Не удалось удалить: " + (e.code || e.message)); });
  }

  // original: пост-оригинал для репоста (null, если удалён); для обычного поста undefined
  function makeCard(p, mineReactions, originals) {
    const original = p.isRepost ? (originals.get(p.repostOf) || null) : undefined;
    return postCard(p, {
      me, char, original, onDelete,
      myReaction: mineReactions.get(p.id) || null,
      onReposted: (np, orig) => { if (canPrepend && canPrepend(np)) prepend(np, orig); }
    });
  }

  async function loadMore() {
    if (loading) return;
    loading = true;
    more.disabled = true;
    note.textContent = "Загружаю…";
    try {
      const r = await fetchPage(last);
      if (isStale()) return;
      if (r.last) last = r.last;
      // Мои реакции и оригиналы репостов: если не вышло, посты всё равно покажутся
      const ids = r.posts.map((p) => p.id);
      const origIds = r.posts.filter((p) => p.isRepost && p.repostOf).map((p) => p.repostOf);
      const [rx, orig] = await Promise.all([
        char && ids.length ? fetchMyReactions(char.id, ids).catch((e) => { console.warn("Реакции:", e); return new Map(); }) : new Map(),
        origIds.length ? fetchByIds(origIds).catch((e) => { console.warn("Оригиналы:", e); return new Map(); }) : new Map()
      ]);
      if (isStale()) return;
      // Чёрный список (только лента): прячем посты заблокированных и репосты их постов
      const hidden = getHidden ? await getHidden().catch((e) => { console.warn("Чёрный список:", e); return new Set(); }) : new Set();
      if (isStale()) return;
      r.posts
        .filter((p) => !hidden.has(p.charId) && !(p.isRepost && hidden.has(orig.get(p.repostOf)?.charId)))
        .forEach((p) => list.append(makeCard(p, rx, orig)));
      note.textContent = list.children.length ? "" : emptyText;
      moreWrap.classList.toggle("hidden", r.done);
    } catch (e) {
      console.error(e);
      if (!isStale()) note.textContent = "Не удалось загрузить: " + (e.code || e.message);
    } finally {
      loading = false;
      more.disabled = false;
    }
  }

  function prepend(post, original) {
    note.textContent = "";
    const originals = new Map();
    if (post.isRepost && original) originals.set(post.repostOf, original);
    list.prepend(makeCard(post, new Map(), originals));
  }

  function reload() {
    list.textContent = "";
    last = null;
    moreWrap.classList.add("hidden");
    return loadMore();
  }

  more.onclick = loadMore;
  reload();
  return { reload, prepend };
}
