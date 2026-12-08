// Блок комментариев под постом: список (старые сверху), ответы на один уровень, поле «написать».
// Весь текст выводится через textContent (безопасно от вставки HTML).
import { el, fmt } from "../../../js/lib/dom.js";
import { charById } from "../characters.js";
import { navigate } from "../router.js";
import { fetchComments, addComment, removeComment, MAX_COMMENT } from "../comments.js";
import { avatarEl } from "./avatar.js";
import { timeAgo } from "./time.js";

const GONE = "Персонаж удалён или в архиве";

// opts = { post, me, char (кто пишет, может быть null), onCountChange(разница) }
export function mountComments(box, { post, me, char, onCountChange }) {
  let items = [];
  let last = null;
  let done = false;
  let loading = false;

  const listEl = el("div", "soc-cm-list");
  const note = el("div", "soc-cm-note");
  const moreWrap = el("div", "soc-more-wrap hidden");
  const more = el("button", "soc-btn", "Показать ещё комментарии");
  more.type = "button";
  moreWrap.append(more);
  const formSlot = el("div", "soc-cm-formslot");
  box.append(listEl, note, moreWrap, formSlot);

  // Только что написанный комментарий ещё без серверного времени: ставим его в конец
  const ms = (c) => (c.createdAt && c.createdAt.toMillis ? c.createdAt.toMillis() : Infinity);
  const byTime = (a, b) => (ms(a) < ms(b) ? -1 : ms(a) > ms(b) ? 1 : 0);

  function render() {
    listEl.textContent = "";
    const sorted = items.slice().sort(byTime);
    const replies = new Map();
    sorted.filter((c) => c.parentId).forEach((c) => {
      if (!replies.has(c.parentId)) replies.set(c.parentId, []);
      replies.get(c.parentId).push(c);
    });
    sorted.filter((c) => !c.parentId).forEach((top) => {
      const thread = el("div", "soc-cm-thread");
      thread.append(node(top, null));
      (replies.get(top.id) || []).forEach((r) => thread.append(node(r, top)));
      listEl.append(thread);
    });
    note.textContent = items.length ? "" : (done ? "Комментариев пока нет." : "");
    moreWrap.classList.toggle("hidden", done);
  }

  function canDelete(c, parent) {
    return me.isAdmin || c.ownerUid === me.uid || post.ownerUid === me.uid || (!!parent && parent.ownerUid === me.uid);
  }

  async function remove(c) {
    const hasReplies = !c.parentId && items.some((x) => x.parentId === c.id);
    if (!confirm(hasReplies ? "Удалить комментарий вместе с ответами?" : "Удалить комментарий?")) return;
    try {
      const n = await removeComment({ post, comment: c });
      items = items.filter((x) => x.id !== c.id && x.parentId !== c.id);
      onCountChange(-n);
      render();
    } catch (e) {
      console.error(e);
      alert("Не удалось удалить: " + (e.code || e.message));
    }
  }

  function node(c, parent) {
    const isReply = !!c.parentId;
    const who = charById(c.charId);
    const row = el("div", "soc-cm" + (isReply ? " reply" : ""));
    const body = el("div", "soc-cm-body");

    const head = el("div", "soc-cm-head");
    if (who) {
      const nameBtn = el("button", "soc-linkbtn soc-post-name", who.name);
      nameBtn.type = "button";
      nameBtn.onclick = () => navigate("profile", { char: who.id });
      head.append(nameBtn);
    } else {
      head.append(el("span", "soc-post-name", GONE));
    }
    const time = el("span", "soc-muted soc-post-time", timeAgo(c.createdAt));
    time.title = fmt(c.createdAt);
    head.append(time);

    const text = el("div", "soc-cm-text");
    if (isReply && c.replyToCharId) {
      const to = charById(c.replyToCharId);
      text.append(el("span", "soc-cm-to", "↪ " + (to ? to.name : "персонаж удалён") + " "));
    }
    text.append(document.createTextNode(c.text || ""));

    const acts = el("div", "soc-cm-acts");
    const slot = el("div", "soc-cm-slot");
    if (char) {
      const reply = el("button", "", "Ответить");
      reply.type = "button";
      reply.onclick = () => {
        if (slot.firstChild) { slot.textContent = ""; return; }
        slot.append(makeForm({
          parentId: isReply ? c.parentId : c.id,           // ответ на ответ привязываем к тому же верхнему комментарию
          replyToCharId: isReply ? c.charId : "",
          placeholder: "Ответ для " + (who ? who.name : "…"),
          onDone: () => { slot.textContent = ""; }
        }));
      };
      acts.append(reply);
    }
    if (canDelete(c, parent)) {
      const del = el("button", "", "Удалить");
      del.type = "button";
      del.onclick = () => remove(c);
      acts.append(del);
    }

    body.append(head, text, acts, slot);
    row.append(avatarEl(who || { name: "?", avatar: "" }), body);
    return row;
  }

  // Поле ввода (и для нового комментария, и для ответа)
  function makeForm({ parentId = "", replyToCharId = "", placeholder, onDone }) {
    const form = el("div", "soc-cm-form");
    const ta = document.createElement("textarea");
    ta.maxLength = MAX_COMMENT;
    ta.rows = 2;
    ta.placeholder = placeholder;
    const bar = el("div", "soc-cm-bar");
    const count = el("span", "soc-muted soc-counter", "0 / " + MAX_COMMENT);
    const err = el("span", "soc-cm-err");
    const send = el("button", "soc-btn primary", parentId ? "Ответить" : "Отправить");
    send.type = "button";
    send.disabled = true;
    bar.append(count, err, el("span", "soc-spacer"));
    if (parentId && onDone) {
      const cancel = el("button", "soc-btn", "Отмена");
      cancel.type = "button";
      cancel.onclick = onDone;
      bar.append(cancel);
    }
    bar.append(send);
    form.append(ta, bar);

    ta.addEventListener("input", () => {
      count.textContent = ta.value.length + " / " + MAX_COMMENT;
      send.disabled = !ta.value.trim();
    });
    ta.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") send.click(); });
    send.onclick = async () => {
      const t = ta.value.trim();
      if (!t || send.disabled) return;
      send.disabled = true;
      err.textContent = "";
      try {
        const c = await addComment({ post, char, ownerUid: me.uid, text: t, parentId, replyToCharId });
        items.push(c);
        onCountChange(1);
        ta.value = "";
        count.textContent = "0 / " + MAX_COMMENT;
        render();
        if (onDone) onDone();
      } catch (e) {
        console.error(e);
        err.textContent = e.code === "permission-denied"
          ? "Нет прав: проверь, что правила Firestore для соцсети опубликованы."
          : "Не отправилось: " + (e.code || e.message);
        send.disabled = false;
      }
    };
    return form;
  }

  async function loadMore() {
    if (loading) return;
    loading = true;
    more.disabled = true;
    note.textContent = "Загружаю комментарии…";
    try {
      const r = await fetchComments(post.id, last);
      if (r.last) last = r.last;
      // Если комментарий уже есть (мы его только что написали), заменяем версией с сервера
      const idx = new Map(items.map((c, i) => [c.id, i]));
      r.comments.forEach((c) => { if (idx.has(c.id)) items[idx.get(c.id)] = c; else items.push(c); });
      done = r.done;
      note.textContent = "";
      render();
    } catch (e) {
      console.error(e);
      note.textContent = "Не удалось загрузить комментарии: " + (e.code || e.message);
    }
    loading = false;
    more.disabled = false;
  }

  more.onclick = loadMore;
  if (char) {
    formSlot.append(makeForm({ placeholder: "Комментарий от лица " + char.name + "…" }));
  } else {
    formSlot.append(el("p", "soc-muted", "Чтобы комментировать, нужен персонаж."));
  }
  loadMore();
}
