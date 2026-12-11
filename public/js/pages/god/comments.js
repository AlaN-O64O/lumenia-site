// Комментарии под персонажем (god.html). Общие для всех вкладок и версий: characters/{id}/comments.
// parentId — id комментария верхнего уровня ("" у самого комментария); ответ на ответ привязывается к нему же,
// replyToNick / replyToUid — кому именно отвечают (нужно для «↪ ник» и уведомления).
import { db } from "../../core/firebase.js";
import { pushNotice } from "../../core/notify.js";
import { collection, doc, getDoc, getDocs, writeBatch, serverTimestamp } from "../../core/sdk/firestore.js";
import { $, el, fmt, userAvatar } from "../../lib/dom.js";
import { state } from "./state.js";

const MAX = 1000;     // длина комментария
const PAGE = 20;      // сколько комментариев показывать за раз
const profiles = new Map();   // uid → { nick, avatar } (публичная коллекция profiles)

async function profileOf(uid) {
  if (!profiles.has(uid)) {
    let p = {};
    try {
      const s = await getDoc(doc(db, "profiles", uid));
      if (s.exists()) p = s.data();
    } catch (e) { /* нет профиля: покажем букву */ }
    profiles.set(uid, p);
  }
  return profiles.get(uid);
}

export async function initComments() {
  const { me, id: charId, c: ch } = state;
  const box = $("comments");
  const myUid = me.isMember ? me.user.uid : null;   // гости комментировать не могут
  const isOwner = !!myUid && (ch.ownerUids || []).includes(myUid);
  const col = collection(db, "characters", charId, "comments");
  const time = (c) => (c.createdAt ? c.createdAt.toMillis() : 0);

  let all = [];
  let shown = PAGE;
  box.classList.remove("hidden");

  async function load() {
    const snap = await getDocs(col);
    all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    await Promise.all([...new Set(all.map((c) => c.authorUid))].map(profileOf));
    render();
  }

  // Отправка: комментарий и уведомления лежат в одном пакете
  async function post({ text, parentId, replyToNick, replyToUid }) {
    const ref = doc(col);
    const batch = writeBatch(db);
    batch.set(ref, {
      text, author: me.nick, authorUid: myUid,
      parentId, replyToNick, replyToUid, createdAt: serverTimestamp()
    });

    // Кого уведомить: владельцы — «новый комментарий»; тот, кому ответили, — «ответил(а) тебе» (это важнее)
    const who = new Map();
    for (const u of ch.ownerUids || []) who.set(u, "comment_new");
    if (parentId) {
      const parent = all.find((x) => x.id === parentId);
      if (parent && parent.authorUid) who.set(parent.authorUid, "comment_reply");
      if (replyToUid) who.set(replyToUid, "comment_reply");
    }
    who.delete(myUid);   // себе не пишем

    const snippet = text.length > 120 ? text.slice(0, 117) + "…" : text;
    const req = { id: ref.id, charId, charName: ch.name, authorNick: me.nick, kind: snippet };
    for (const [uid, type] of who) pushNotice(batch, db, uid, type, req, me);
    await batch.commit();
  }

  // Поле ввода: текст, счётчик, кнопка. После отправки список перерисовывается целиком.
  function makeForm({ parentId = "", replyToNick = "", replyToUid = "", placeholder, onCancel }) {
    const form = el("div", "cm-form");
    const ta = el("textarea");
    ta.maxLength = MAX;
    ta.rows = parentId ? 2 : 3;
    ta.placeholder = placeholder;
    const bar = el("div", "cm-bar");
    const count = el("span", "cm-count", "0 / " + MAX);
    const err = el("span", "cm-err");
    const send = el("button", "", parentId ? "Ответить" : "Отправить");
    bar.append(count, err);
    if (onCancel) {
      const cancel = el("button", "cm-ghost", "Отмена");
      cancel.onclick = onCancel;
      bar.append(cancel);
    }
    bar.append(send);
    form.append(ta, bar);

    ta.oninput = () => { count.textContent = ta.value.length + " / " + MAX; };
    send.onclick = async () => {
      const text = ta.value.trim();
      err.textContent = "";
      if (!text) { err.textContent = "Напиши хоть что-нибудь."; return; }
      send.disabled = true;
      try {
        await post({ text, parentId, replyToNick, replyToUid });
        await load();
      } catch (e) {
        err.textContent = "Не отправилось: " + e.message;
        send.disabled = false;
      }
    };
    return form;
  }

  async function remove(c) {
    const withReplies = !c.parentId && all.some((x) => x.parentId === c.id);
    if (!confirm(withReplies ? "Удалить комментарий вместе с ответами?" : "Удалить комментарий?")) return;
    const batch = writeBatch(db);
    batch.delete(doc(col, c.id));
    if (!c.parentId) {
      for (const r of all.filter((x) => x.parentId === c.id)) batch.delete(doc(col, r.id));
    }
    try {
      await batch.commit();
      await load();
    } catch (e) {
      alert("Не удалось удалить: " + e.message);
    }
  }

  function commentNode(c) {
    const isReply = !!c.parentId;
    const parent = isReply ? all.find((x) => x.id === c.parentId) : null;
    const canDelete = !!myUid && (me.isAdmin || isOwner || c.authorUid === myUid || (!!parent && parent.authorUid === myUid));

    const node = el("div", "cm" + (isReply ? " cm-reply" : ""));
    const p = profiles.get(c.authorUid) || {};
    const body = el("div", "cm-body");

    const head = el("div", "cm-head");
    head.append(el("b", "", c.author || "?"), el("span", "muted", " · " + fmt(c.createdAt)));

    const text = el("div", "cm-text");
    if (isReply && c.replyToNick) text.append(el("span", "cm-to", "↪ " + c.replyToNick + " "));
    text.append(document.createTextNode(c.text || ""));   // как текст, не как HTML

    const acts = el("div", "cm-acts");
    const slot = el("div", "cm-slot");
    if (myUid) {
      const reply = el("button", "", "Ответить");
      reply.onclick = () => {
        if (slot.firstChild) { slot.innerHTML = ""; return; }
        slot.append(makeForm({
          parentId: isReply ? c.parentId : c.id,
          replyToNick: isReply ? c.author || "" : "",
          replyToUid: isReply ? c.authorUid || "" : "",
          placeholder: "Ответ для " + (c.author || "?") + "…",
          onCancel: () => { slot.innerHTML = ""; }
        }));
      };
      acts.append(reply);
    }
    if (canDelete) {
      const del = el("button", "", "Удалить");
      del.onclick = () => remove(c);
      acts.append(del);
    }

    body.append(head, text, acts, slot);
    node.append(userAvatar(p.avatar, c.author, "cm-ava", p.role), body);
    return node;
  }

  function render() {
    box.innerHTML = "";
    box.append(el("h2", "cm-title", "Комментарии" + (all.length ? " · " + all.length : "")));
    if (myUid) box.append(makeForm({ placeholder: "Оставь комментарий о персонаже…" }));
    else box.append(el("p", "muted", me.isGuest
      ? "Комментарии откроются, когда аккаунт станет полноценным."
      : "Войди в аккаунт, чтобы оставить комментарий."));

    const top = all.filter((c) => !c.parentId).sort((a, b) => time(b) - time(a));   // новые сверху
    if (!top.length) { box.append(el("p", "muted", "Комментариев пока нет. Будь первым!")); return; }

    for (const c of top.slice(0, shown)) {
      const thread = el("div", "cm-thread");
      thread.append(commentNode(c));
      const replies = all.filter((r) => r.parentId === c.id).sort((a, b) => time(a) - time(b));   // ответы по порядку
      for (const r of replies) thread.append(commentNode(r));
      box.append(thread);
    }
    if (top.length > shown) {
      const more = el("button", "cm-ghost", "Показать ещё (" + (top.length - shown) + ")");
      more.onclick = () => { shown += PAGE; render(); };
      box.append(more);
    }
  }

  await load();
  // Пришли по ссылке из уведомления: прокручиваем к комментариям
  if (location.hash === "#comments") box.scrollIntoView({ behavior: "smooth" });
}