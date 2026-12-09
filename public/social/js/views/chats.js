// Раздел «Чаты»: список и заявки (?view=chats), чат (?view=chats&with=ID&me=ID), группа (&group=ID).
import { el } from "../../../js/lib/dom.js";
import { pickFiles, uploadImage } from "../../../js/lib/cloudinary.js";
import { charById, allCharacters } from "../characters.js";
import { ctx, currentChar } from "../state.js";
import { navigate } from "../router.js";
import { avatarEl } from "../ui/avatar.js";
import { openModal } from "../ui/modal.js";
import { timeAgo } from "../ui/time.js";
import * as api from "../chats.js";
import { openGroupModal } from "../ui/group-modal.js";

const gone = { name: "Персонаж удалён", avatar: "" };
const svg = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
const ICON = {
  back: svg('<path d="M19 12H5M12 19l-7-7 7-7"/>'),
  send: svg('<path d="M22 2 11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>'),
  image: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>')
};
const button = (cls, text, onclick) => { const b = el("button", cls, text); b.type = "button"; b.onclick = onclick; return b; };
const roundBtn = (cls, icon, title, onclick) => { const b = el("button", "soc-round " + cls); b.type = "button"; b.title = title; b.innerHTML = icon; b.onclick = onclick; return b; };
const openWith = (id) => navigate("chats", { with: id, me: currentChar().id });

// Возвращает функцию «отписаться», роутер вызовет её при уходе из раздела
export function renderChats(host, { params, isStale }) {
  const char = currentChar();
  if (!char) { host.append(el("p", "soc-muted", "Нужен персонаж.")); return; }
  if (params.group && params.me === char.id) return renderChat(host, char, null, isStale, params.group);
  if (params.with && params.me === char.id && params.with !== char.id) return renderGate(host, char, params.with, isStale);
  return renderList(host, char);
}

function renderList(host, char) {
  const top = el("div", "soc-feed-top");
  top.append(el("h2", "", "Чаты"), button("soc-btn primary", "+ Новый чат", () => pick(char)),
    button("soc-btn", "+ Группа", () => openGroupModal({ char })));
  const reqBox = el("div");
  const list = el("div", "soc-card");
  list.append(el("p", "soc-muted", "Загружаю…"));
  host.append(top, reqBox, list);

  let chats = null;
  let reads = null;
  let reqs = [];

  const answer = async (r, ok) => {
    try { await api.answerRequest(r, ok); } catch (e) { console.error(e); alert("Не получилось: " + (e.code || e.message)); }
  };
  function drawReq() {
    reqBox.textContent = "";
    if (!reqs.length) return;
    const card = el("div", "soc-card");
    card.style.marginBottom = "12px";
    card.append(el("b", "", "Заявки на чат: " + reqs.length));
    reqs.forEach((r) => {
      const from = charById(r.fromChar) || gone;
      const to = charById(r.toChar) || gone;
      const row = el("div", "soc-req");
      const text = el("span", "soc-chat-text");
      text.append(el("b", "", from.name),
        el("span", "soc-muted", "хочет написать: " + to.name + (r.text ? " · «" + r.text + "»" : "")));
      row.append(avatarEl(from), text,
        button("soc-btn primary", "Принять", () => answer(r, true)),
        button("soc-btn", "Отклонить", () => answer(r, false)));
      card.append(row);
    });
    reqBox.append(card);
  }

  function draw() {
    if (!chats || !reads) return;
    const at = (c) => c.lastAt?.toMillis() ?? Date.now();
    const mine = chats.filter((c) => c.members.includes(char.id)).sort((a, b) => at(b) - at(a));
    list.textContent = "";
    if (!mine.length) list.append(el("p", "soc-muted", "Чатов пока нет. Нажмите «+ Новый чат»: новому собеседнику сначала уйдёт заявка."));
    mine.forEach((c) => {
      const otherId = c.members.find((m) => m !== char.id);
      const group = c.type === "group";
      const other = group ? c : charById(otherId) || gone;
      const row = button("soc-chat-row", "", () => group ? navigate("chats", { group: c.id, me: char.id }) : openWith(otherId));
      const text = el("span", "soc-chat-text");
      text.append(el("b", "", other.name), el("span", "soc-muted", c.lastMessage.text || "Сообщений пока нет"));
      row.append(avatarEl(other), text, el("span", "soc-muted", timeAgo(c.lastAt)));
      const from = c.lastMessage.charId;
      if (from && from !== char.id && at(c) > (reads.get(c.id) || 0)) row.append(el("span", "soc-unread"));
      list.append(row);
    });
  }
  const offChats = api.watchChats(ctx.me.uid, (v) => { chats = v; draw(); });
  const offReads = api.watchReads(char.id, (v) => { reads = v; draw(); });
  const offReq = api.watchIncoming(ctx.me.uid, (v) => { reqs = v; drawReq(); });
  return () => { offChats(); offReads(); offReq(); };
}

function pick(char) {
  const { body, close } = openModal("Кому написать");
  body.append(el("p", "soc-muted", "С новым собеседником чат откроется, когда владелец персонажа примет заявку."));
  allCharacters().filter((c) => c.id !== char.id).forEach((c) => {
    const row = button("soc-chat-row", "", () => { close(); openWith(c.id); });
    row.append(avatarEl(c), el("span", "soc-chat-text", c.name));
    body.append(row);
  });
}

// Экран перед личным чатом: если чата ещё нет, нужна заявка владельцу персонажа
function renderGate(host, char, otherId, isStale) {
  const other = charById(otherId);
  let inner = null;
  let left = false;
  const stop = () => { left = true; if (inner) inner(); };
  const top = el("div", "soc-feed-top");
  top.append(button("soc-btn", "← Чаты", () => navigate("chats")));
  if (!other) { host.append(top, el("p", "soc-muted", "Такой персонаж не найден (возможно, он в архиве).")); return stop; }
  const card = el("div", "soc-card soc-gatecard");
  card.append(el("p", "soc-muted", "Проверяю…"));
  host.append(top, card);

  const open = () => { host.textContent = ""; inner = renderChat(host, char, otherId, isStale); };
  const err = el("div", "soc-cm-err");

  function draw(st) {
    card.textContent = "";
    card.append(avatarEl(other, true), el("h2", "", other.name));
    const say = (t) => card.append(el("p", "soc-muted", t));
    if (st.state === "none" || st.state === "declined") {
      say(st.state === "declined"
        ? "Владелец отклонил прошлую заявку. Можно отправить новую."
        : "Чтобы написать этому персонажу, сначала нужно отправить заявку на чат. Её увидит владелец персонажа.");
      const ta = document.createElement("textarea");
      ta.className = "soc-repost-ta";
      ta.rows = 2;
      ta.maxLength = 200;
      ta.placeholder = "Пара слов для владельца (необязательно)";
      const send = button("soc-btn primary", "Отправить заявку", async () => {
        send.disabled = true;
        err.textContent = "";
        try {
          await api.sendRequest(char, other, ctx.me.uid, ta.value.trim(), st.state === "declined");
          draw({ state: "sent" });
        } catch (e) {
          console.error(e);
          err.textContent = e.code === "permission-denied"
            ? "Не получилось: возможно, этот персонаж добавил вас в чёрный список."
            : "Ошибка: " + (e.code || e.message);
          send.disabled = false;
        }
      });
      card.append(ta, send, err);
    } else if (st.state === "sent") {
      say("Заявка отправлена. Чат откроется, когда владелец персонажа её примет.");
    } else if (st.state === "incoming") {
      say(other.name + " хочет написать вам" + (st.req.text ? ": «" + st.req.text + "»" : "."));
      const reply = async (ok) => {
        err.textContent = "";
        try { await api.answerRequest(st.req, ok); if (ok) open(); else navigate("chats"); }
        catch (e) { console.error(e); err.textContent = "Ошибка: " + (e.code || e.message); }
      };
      const row = el("div", "soc-editor-row");
      row.append(button("soc-btn primary", "Принять", () => reply(true)), button("soc-btn", "Отклонить", () => reply(false)));
      card.append(row, err);
    }
  }

  api.getDmState(char, other, ctx.me.uid).then((st) => {
    if (left || isStale()) return;
    if (["chat", "free", "accepted"].includes(st.state)) { open(); return; }
    draw(st);
  }).catch((e) => { console.error(e); card.textContent = "Не удалось проверить: " + (e.code || e.message); });
  return stop;
}

function renderChat(host, char, otherId, isStale, groupId) {
  const other = groupId ? { name: "Группа" } : charById(otherId) || gone;
  const title = el("h2", "", other.name);
  const ava = el("span");
  if (!groupId) ava.append(avatarEl(other));
  let info = null;
  const settings = button("soc-btn hidden", "Участники", () => openGroupModal({ char, id: groupId, info }));
  const head = el("div", "soc-chathead");
  head.append(roundBtn("", ICON.back, "К чатам", () => navigate("chats")), ava, title, settings);

  const older = button("soc-btn hidden", "Показать раньше", null);
  const box = el("div", "soc-msgs");
  const err = el("div", "soc-cm-err");
  const ta = document.createElement("textarea");
  ta.rows = 1;
  ta.maxLength = 2000;
  ta.placeholder = "Сообщение…";
  ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 140) + "px"; });
  const send = roundBtn("send", ICON.send, "Отправить (Enter)", null);
  send.disabled = true;
  const photo = roundBtn("", ICON.image, "Фото", async () => {
    const files = await pickFiles(false);
    if (!files.length || send.disabled) return;
    photo.disabled = true;
    err.textContent = "Загружаю…";
    try {
      const url = await uploadImage(files[0], "art");
      await api.sendMessage(chatId, char.id, ctx.me.uid, "", url);
      err.textContent = "";
    } catch (e) {
      console.error(e);
      err.textContent = "Не отправлено: " + (e.code || e.message);
    }
    photo.disabled = false;
  });
  const compose = el("div", "soc-compose");
  compose.append(photo, ta, send);
  const view = el("div", "soc-chatview");
  view.append(head, older, box, err, compose);
  host.append(view);

  const all = new Map();             // id → документ: ничего не теряем, когда окно последних 50 сдвигается
  const time = (d) => d.data({ serverTimestamps: "estimate" }).createdAt.toMillis();
  const sorted = () => [...all.values()].sort((a, b) => time(a) - time(b));
  function draw(toBottom) {
    box.textContent = "";
    sorted().forEach((d) => {
      const m = d.data();
      if (m.type === "system") { box.append(el("div", "soc-msg-system soc-muted", m.text)); return; }
      const item = el("div", "soc-msg" + (m.charId === char.id ? " mine" : ""));
      if (groupId && m.charId !== char.id) item.append(el("b", "", (charById(m.charId) || gone).name));
      if (m.image?.startsWith("https://")) {
        const link = el("a");
        link.href = m.image;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        const img = document.createElement("img");
        img.src = m.image;
        img.alt = "";
        img.onload = () => { if (toBottom) box.scrollTop = box.scrollHeight; };
        link.append(img);
        item.append(link);
      }
      item.append(el("div", "", m.text), el("small", "soc-muted", timeAgo(m.createdAt)));
      box.append(item);
    });
    if (toBottom) box.scrollTop = box.scrollHeight;
  }

  let off = null;
  const offInfo = groupId ? api.watchChat(groupId, (v) => {
    info = v;
    title.textContent = v.name;
    ava.textContent = "";
    ava.append(avatarEl(v));
    settings.classList.remove("hidden");
  }, () => {
    box.textContent = "";
    err.textContent = "Вы больше не участник этого чата.";
    send.disabled = true;
    settings.classList.add("hidden");
  }) : null;
  let left = false;
  let chatId = "";
  (async () => {
    try {
      chatId = groupId || await api.openDm(char, charById(otherId));
      if (left || isStale()) return;
      send.disabled = false;
      let first = true;
      off = api.watchMessages(chatId, (docs) => {
        docs.forEach((d) => all.set(d.id, d));
        if (first) { older.classList.toggle("hidden", docs.length < 50); first = false; }
        draw(true);
        if (docs[0] && docs[0].data().charId !== char.id) api.markRead(chatId, char.id, ctx.me.uid);
      });
    } catch (e) {
      console.error(e);
      err.textContent = "Не удалось открыть чат: " + (e.code || e.message);
    }
  })();

  older.onclick = async () => {
    const docs = await api.olderMessages(chatId, sorted()[0]);
    docs.forEach((d) => all.set(d.id, d));
    older.classList.toggle("hidden", docs.length < 50);
    draw(false);
  };
  send.onclick = () => {
    const text = ta.value.trim();
    if (!text || send.disabled) return;
    ta.value = "";
    ta.style.height = "";
    err.textContent = "";
    api.sendMessage(chatId, char.id, ctx.me.uid, text).catch((e) => {
      console.error(e);
      ta.value = text;
      err.textContent = e.code === "permission-denied" ? "Не отправлено: возможно, вы в чёрном списке." : "Не отправлено: " + (e.code || e.message);
    });
  };
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send.click(); } });
  return () => { left = true; if (off) off(); if (offInfo) offInfo(); };
}