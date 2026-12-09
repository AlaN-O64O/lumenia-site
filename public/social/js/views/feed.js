// Основная лента: окошко «написать пост» от текущего персонажа + все посты, новые сверху.
// Постранично (по 20), без постоянной подписки на базу: новые посты по кнопке «Обновить».
import { el } from "../../../js/lib/dom.js";
import { pickFiles, uploadImage } from "../../../js/lib/cloudinary.js";
import { ctx, currentChar } from "../state.js";
import { avatarEl } from "../ui/avatar.js";
import { createPostList } from "../ui/post-list.js";
import { fetchPage, createPost, MAX_TEXT, MAX_IMAGES, fetchFollowingPage } from "../posts.js";
import { followingIds, blockedIds } from "../relations.js";

let tab = "all";                     // какая закладка открыта: все или подписки

export function renderFeed(host, { isStale }) {
  const me = ctx.me;
  const char = currentChar();

  const top = el("div", "soc-feed-top");
  top.append(el("h2", "", "Лента"));
  const refresh = el("button", "soc-btn", "Обновить");
  refresh.type = "button";
  top.append(refresh);

  const composerBox = el("div");
  const tabs = el("div", "soc-tabs");
  const listBox = el("div");
  host.append(top, composerBox, tabs, listBox);

  let pl = null;
  let token = 0;
  function show(key) {
    tab = key;
    const my = ++token;
    [...tabs.children].forEach((b) => b.classList.toggle("active", b.dataset.key === key));
    listBox.textContent = "";
    const subs = key === "subs" && char;
    let ids = null;                  // на кого подписан (грузим один раз на открытие)
    let hidden = null;
    pl = createPostList(listBox, {
      me, char,
      isStale: () => isStale() || my !== token,
      fetchPage: !subs ? fetchPage : async (after) => {
        if (!after || !ids) ids = await followingIds(char.id);
        return fetchFollowingPage(ids, after);
      },
      getHidden: () => char ? (hidden ||= blockedIds(char.id)) : Promise.resolve(new Set()),
      emptyText: subs ? "Здесь пока пусто. Подпишитесь на кого-нибудь в его профиле." : "Постов пока нет. Напишите первый!",
      canPrepend: () => !subs
    });
  }
  if (char) {
    [["all", "Все"], ["subs", "Подписки"]].forEach(([key, label]) => {
      const b = el("button", "soc-tab", label);
      b.type = "button";
      b.dataset.key = key;
      b.onclick = () => show(key);
      tabs.append(b);
    });
  }
  show(char ? tab : "all");
  refresh.onclick = () => show(tab);

  if (char) {
    buildComposer(composerBox, char, (post) => { if (tab === "subs") show("all"); else pl.prepend(post); });
  } else {
    const c = el("div", "soc-card");
    c.append(el("p", "soc-muted", "У вас пока нет персонажей, писать посты не от кого. Читать ленту можно."));
    composerBox.append(c);
  }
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
  const spLabel = el("label", "soc-spoiler-check");
  const spBox = document.createElement("input");
  spBox.type = "checkbox";
  spLabel.append(spBox, " 🙈 Спойлер");
  spLabel.title = "Пост будет размыт, пока на него не нажмут";
  bar.append(photoBtn, spLabel, counter, status, el("span", "soc-spacer"), send);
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
      const post = await createPost({ char, ownerUid: ctx.me.uid, text: ta.value.trim(), images: [...images], spoiler: spBox.checked });
      ta.value = "";
      spBox.checked = false;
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
