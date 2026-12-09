// Карточка одного поста. Весь текст выводится через textContent (безопасно от вставки HTML).
// Кнопки: 👍 👎 💬 (этап 2) и 🔁 репост (этап 3). У репоста внутри показывается карточка оригинала.
import { el, fmt } from "../../../js/lib/dom.js";
import { charById } from "../characters.js";
import { navigate } from "../router.js";
import { editPost, MAX_TEXT } from "../posts.js";
import { openModal } from "./modal.js";
import { notify } from "../notifs.js";
import { setReaction, deltas } from "../reactions.js";
import { avatarEl } from "./avatar.js";
import { timeAgo } from "./time.js";
import { openReactorsModal } from "./reactors-modal.js";
import { mountComments } from "./comments-box.js";
import { openRepostModal } from "./repost-modal.js";

const isHttps = (u) => typeof u === "string" && u.startsWith("https://");

// Сетка картинок (только https-ссылки; правила базы пускают лишь Cloudinary)
function imagesGrid(list) {
  const imgs = (Array.isArray(list) ? list : []).filter(isHttps);
  if (!imgs.length) return null;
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
  return grid;
}

// Спойлер: тело поста размыто, поверх кнопка. Клик показывает.
function setSpoiler(box, on) {
  box.classList.toggle("soc-spoiler", !!on);
  box.querySelector(":scope > .soc-spoiler-btn")?.remove();
  if (!on || !box.children.length) return;
  const b = el("button", "soc-spoiler-btn", "🙈 Спойлер · нажмите, чтобы показать");
  b.type = "button";
  b.onclick = () => { box.classList.remove("soc-spoiler"); b.remove(); };
  box.append(b);
}

// Оригинал внутри репоста: компактная карточка без кнопок. orig = null → «пост удалён».
function quoteCard(orig) {
  const q = el("div", "soc-quote");
  if (!orig) {
    q.append(el("p", "soc-muted", "Пост удалён"));
    return q;
  }
  const c = charById(orig.charId);
  const who = c || { name: orig.charName || "Без имени", avatar: "" };
  const head = el("div", "soc-post-head");
  head.append(avatarEl(who));
  const names = el("div", "soc-post-who");
  if (c) {
    const nameBtn = el("button", "soc-linkbtn soc-post-name", who.name);
    nameBtn.type = "button";
    nameBtn.onclick = () => navigate("profile", { char: c.id });
    names.append(nameBtn);
  } else {
    names.append(el("span", "soc-post-name", who.name));
    names.append(el("span", "soc-tag", "персонаж удалён или в архиве"));
  }
  names.append(el("span", "soc-muted soc-post-time", timeAgo(orig.createdAt)));
  head.append(names);
  q.append(head);
  const qb = el("div", "soc-post-body");
  if (orig.text) qb.append(el("p", "soc-post-text", orig.text));
  const g = imagesGrid(orig.images);
  if (g) qb.append(g);
  q.append(qb);
  setSpoiler(qb, orig.spoiler);
  return q;
}

// opts = { me, char (текущий персонаж или null), myReaction ("like" | "dislike" | null),
//          original (для репоста: пост-оригинал или null, если удалён), onDelete(post, cardElement),
//          onReposted(новыйРепост, оригинал) }
export function postCard(post, { me, char, myReaction = null, original, onDelete, onReposted }) {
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
  const edited = el("span", "soc-muted soc-post-time" + (post.editedAt ? "" : " hidden"), "изменён");
  names.append(edited);
  head.append(names);

  if (post.ownerUid === me.uid) {
    const pen = el("button", "soc-post-del", "✎");
    pen.type = "button";
    pen.title = "Изменить текст";
    pen.onclick = () => {
      const { body, close } = openModal("Изменить пост");
      const ta = document.createElement("textarea");
      ta.className = "soc-repost-ta";
      ta.rows = 5;
      ta.maxLength = MAX_TEXT;
      ta.value = post.text || "";
      const spLabel = el("label", "soc-spoiler-check");
      const spBox = document.createElement("input");
      spBox.type = "checkbox";
      spBox.checked = !!post.spoiler;
      spLabel.append(spBox, " 🙈 Спойлер (размыть пост)");
      const err = el("div", "soc-cm-err");
      const save = el("button", "soc-btn primary", "Сохранить");
      save.type = "button";
      save.onclick = async () => {
        const text = ta.value.trim();
        try {
          await editPost(post.id, text, spBox.checked);
          post.text = text;
          post.spoiler = spBox.checked;
          let p = bodyBox.querySelector(":scope > .soc-post-text");
          if (!p) { p = el("p", "soc-post-text"); bodyBox.prepend(p); }
          p.textContent = text;
          setSpoiler(bodyBox, post.spoiler);
          edited.classList.remove("hidden");
          close();
        } catch (e) {
          console.error(e);
          err.textContent = !text ? "Пост без картинок не может быть пустым." : "Не сохранилось: " + (e.code || e.message);
        }
      };
      body.append(ta, spLabel, err, save);
    };
    head.append(pen);
  }

  if (me.isAdmin || post.ownerUid === me.uid) {
    const del = el("button", "soc-post-del", "✕");
    del.type = "button";
    del.title = "Удалить пост";
    del.onclick = () => onDelete(post, card);
    head.append(del);
  }
  card.append(head);

  // Тело поста (текст + картинки)
  const bodyBox = el("div", "soc-post-body");
  if (post.text) bodyBox.append(el("p", "soc-post-text", post.text));
  const grid = imagesGrid(post.images);
  if (grid) bodyBox.append(grid);
  card.append(bodyBox);
  setSpoiler(bodyBox, post.spoiler);
  
  // Репост: внутри карточка оригинала
  if (post.isRepost) {
    card.insertBefore(el("div", "soc-repost-label", "🔁 Репост"), card.children[1] || null);
    card.append(quoteCard(original || null));
  }

  // ---- Кнопки под постом ----
  let mine = myReaction;      // что поставил текущий персонаж
  let busy = false;
  let box = null;             // блок комментариев (создаётся при первом открытии)

  const actBtn = (icon, title) => {
    const b = el("button", "soc-act", icon);
    b.type = "button";
    b.title = title;
    return b;
  };
  const numBtn = (title) => {
    const b = el("button", "soc-actnum");
    b.type = "button";
    b.title = title;
    return b;
  };

  const bar = el("div", "soc-actions");
  const likeBtn = actBtn("👍", "Нравится");
  const likeNum = numBtn("Кто лайкнул");
  const disBtn = actBtn("👎", "Не нравится");
  const disNum = numBtn("Кто дизлайкнул");
  const cmBtn = actBtn("💬", "Комментарии");
  const cmNum = el("span", "soc-actnum static");
  const rpBtn = actBtn("🔁", "Репост");
  const rpNum = el("span", "soc-actnum static");
  const group = (...kids) => { const g = el("span", "soc-actgroup"); g.append(...kids); return g; };
  bar.append(group(likeBtn, likeNum), group(disBtn, disNum), group(cmBtn, cmNum), group(rpBtn, rpNum));
  card.append(bar);

  function draw() {
    const l = post.likes || 0;
    const d = post.dislikes || 0;
    likeBtn.classList.toggle("on", mine === "like");
    disBtn.classList.toggle("on", mine === "dislike");
    likeNum.textContent = String(l);
    disNum.textContent = String(d);
    likeNum.disabled = l === 0;
    disNum.disabled = d === 0;
    cmNum.textContent = String(post.comments || 0);
    rpNum.textContent = String(post.reposts || 0);
    const noChar = !char;
    likeBtn.disabled = disBtn.disabled = noChar || busy;
    if (noChar) likeBtn.title = disBtn.title = rpBtn.title = "Нужен персонаж";
    // репостнуть можно, если есть кому репостить и оригинал на месте
    const gone = post.isRepost && !original;
    rpBtn.disabled = noChar || gone;
    if (gone) rpBtn.title = "Оригинал удалён";
  }

  async function react(type) {
    if (!char || busy) return;
    busy = true;
    draw();
    const prev = mine;
    const next = prev === type ? null : type;          // повторный клик снимает реакцию
    try {
      await setReaction({ post, char, ownerUid: me.uid, prev, next });
      const d = deltas(prev, next);
      post.likes = Math.max(0, (post.likes || 0) + d.likes);
      post.dislikes = Math.max(0, (post.dislikes || 0) + d.dislikes);
      mine = next;
      if (next) notify(next, char.id, post.charId, post.id, post.text);
    } catch (e) {
      console.error(e);
      alert(e.code === "permission-denied"
        ? "Нет прав: проверь, что правила Firestore для соцсети опубликованы (или реакция уже изменена в другой вкладке: обнови ленту)."
        : "Не удалось поставить реакцию: " + (e.code || e.message));
    }
    busy = false;
    draw();
  }

  likeBtn.onclick = () => react("like");
  disBtn.onclick = () => react("dislike");
  likeNum.onclick = () => openReactorsModal(post, "like");
  disNum.onclick = () => openReactorsModal(post, "dislike");

  rpBtn.onclick = () => {
    if (!char) return;
    openRepostModal({
      post, char, me,
      onDone: (np) => {
        if (!post.isRepost) post.reposts = (post.reposts || 0) + 1;   // у репоста растёт счётчик оригинала, не его
        draw();
        const orig = post.isRepost ? original : post;
        if (orig) notify("repost", char.id, orig.charId, np.id, np.text);
        if (onReposted) onReposted(np, post.isRepost ? original : post);
      }
    });
  };

  cmBtn.onclick = () => {
    if (!box) {
      box = el("div", "soc-cm-box");
      card.append(box);
      mountComments(box, {
        post, me, char,
        onCountChange: (delta) => { post.comments = Math.max(0, (post.comments || 0) + delta); draw(); }
      });
      cmBtn.classList.add("on");
    } else {
      box.classList.toggle("hidden");
      cmBtn.classList.toggle("on", !box.classList.contains("hidden"));
    }
  };

  draw();
  return card;
}
