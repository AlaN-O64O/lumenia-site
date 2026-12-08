// Основная лента: окошко «написать пост» от текущего персонажа + все посты, новые сверху.
// Постранично (по 20), без постоянной подписки на базу: новые посты по кнопке «Обновить».
import { el } from "../../../js/lib/dom.js";
import { pickFiles, uploadImage } from "../../../js/lib/cloudinary.js";
import { ctx, currentChar } from "../state.js";
import { avatarEl } from "../ui/avatar.js";
import { postCard } from "../ui/post-card.js";
import { fetchPage, createPost, deletePost, MAX_TEXT, MAX_IMAGES } from "../posts.js";

export function renderFeed(host, { isStale }) {
  const me = ctx.me;
  const char = currentChar();

  const top = el("div", "soc-feed-top");
  top.append(el("h2", "", "Лента"));
  const refresh = el("button", "soc-btn", "Обновить");
  refresh.type = "button";
  top.append(refresh);

  const composerBox = el("div");
  const list = el("div", "soc-feed-list");
  const note = el("div", "soc-note");
  const moreWrap = el("div", "soc-more-wrap");
  const more = el("button", "soc-btn", "Показать ещё");
  more.type = "button";
  moreWrap.append(more);
  moreWrap.classList.add("hidden");
  host.append(top, composerBox, list, note, moreWrap);

  let last = null;
  let loading = false;

  function onDelete(post, cardEl) {
    const own = post.ownerUid === me.uid;
    const q = own ? "Удалить этот пост?" : "Удалить пост другого участника (вы админ)?";
    if (!confirm(q)) return;
    deletePost(post.id)
      .then(() => { cardEl.remove(); if (!list.children.length) note.textContent = "Постов пока нет."; })
      .catch((e) => { console.error(e); alert("Не удалось удалить: " + (e.code || e.message)); });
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
      r.posts.forEach((p) => list.append(postCard(p, { me, onDelete })));
      note.textContent = list.children.length ? "" : "Постов пока нет. Напишите первый!";
      moreWrap.classList.toggle("hidden", r.done);
    } catch (e) {
      console.error(e);
      if (!isStale()) note.textContent = "Не удалось загрузить ленту: " + (e.code || e.message);
    } finally {
      loading = false;
      more.disabled = false;
    }
  }

  function loadFirst() {
    list.textContent = "";
    last = null;
    moreWrap.classList.add("hidden");
    return loadMore();
  }

  more.onclick = loadMore;
  refresh.onclick = loadFirst;

  if (char) {
    buildComposer(composerBox, char, (post) => {
      note.textContent = "";
      list.prepend(postCard(post, { me, onDelete }));
    });
  } else {
    const c = el("div", "soc-card");
    c.append(el("p", "soc-muted", "У вас пока нет персонажей, писать посты не от кого. Читать ленту можно."));
    composerBox.append(c);
  }

  loadFirst();
}

// Окошко нового поста: текст, до 4 картинок (грузятся в Cloudinary), кнопка «Опубликовать» (Ctrl+Enter тоже)
function buildComposer(box, char, onPosted) {
  const card = el("div", "soc-card soc-composer");
  const row = el("div", "soc-composer-row");
  const ta = document.createElement("textarea");
  ta.placeholder = "Что нового у " + char.name + "?";
  ta.maxLength = MAX_TEXT;
  ta.rows = 3;
  row.append(avatarEl(char), ta);

  const previews = el("div", "soc-previews");
  const bar = el("div", "soc-composer-bar");
  const photoBtn = el("button", "soc-btn", "📷 Фото");
  photoBtn.type = "button";
  const counter = el("span", "soc-muted soc-counter");
  const status = el("span", "soc-muted soc-status");
  const send = el("button", "soc-btn primary", "Опубликовать");
  send.type = "button";
  bar.append(photoBtn, counter, status, el("span", "soc-spacer"), send);
  card.append(row, previews, bar);
  box.append(card);

  let images = [];
  let busy = false;

  function sync() {
    counter.textContent = ta.value.length + " / " + MAX_TEXT;
    send.disabled = busy || (!ta.value.trim() && images.length === 0);
    photoBtn.disabled = busy || images.length >= MAX_IMAGES;
  }

  function drawPreviews() {
    previews.textContent = "";
    images.forEach((u, i) => {
      const w = el("div", "soc-preview");
      const img = document.createElement("img");
      img.src = u;
      img.alt = "";
      const x = el("button", "soc-preview-x", "✕");
      x.type = "button";
      x.title = "Убрать";
      x.onclick = () => { images.splice(i, 1); drawPreviews(); sync(); };
      w.append(img, x);
      previews.append(w);
    });
  }

  ta.addEventListener("input", sync);
  ta.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") send.click(); });

  photoBtn.onclick = async () => {
    const files = (await pickFiles(true)).slice(0, MAX_IMAGES - images.length);
    if (!files.length) return;
    busy = true;
    sync();
    status.textContent = "Загружаю картинку…";
    try {
      for (const f of files) { images.push(await uploadImage(f, "art")); drawPreviews(); }
      status.textContent = "";
    } catch (e) {
      status.textContent = "Ошибка загрузки: " + e.message;
    }
    busy = false;
    sync();
  };

  send.onclick = async () => {
    if (busy || send.disabled) return;
    busy = true;
    sync();
    status.textContent = "Публикую…";
    try {
      const post = await createPost({ char, ownerUid: ctx.me.uid, text: ta.value.trim(), images: [...images] });
      ta.value = "";
      images = [];
      drawPreviews();
      status.textContent = "";
      onPosted(post);
    } catch (e) {
      console.error(e);
      status.textContent = e.code === "permission-denied"
        ? "Нет прав: проверь, что правила Firestore для соцсети опубликованы."
        : "Не получилось опубликовать: " + e.message;
    }
    busy = false;
    sync();
  };

  sync();
}
