// Раздел «Чаты»: список (?view=chats) и открытый чат (?view=chats&with=ID&me=ID).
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
const button = (cls, text, onclick) => { const b = el("button", cls, text); b.type = "button"; b.onclick = onclick; return b; };
const openWith = (id) => navigate("chats", { with: id, me: currentChar().id });

// Возвращает функцию «отписаться», роутер вызовет её при уходе из раздела
export function renderChats(host, { params, isStale }) {
  const char = currentChar();
  if (!char) { host.append(el("p", "soc-muted", "Нужен персонаж.")); return; }
  if (params.group && params.me === char.id) return renderChat(host, char, null, isStale, params.group);
  if (params.with && params.me === char.id && params.with !== char.id) return renderChat(host, char, params.with, isStale);
  return renderList(host, char);
}

function renderList(host, char) {
  const top = el("div", "soc-feed-top");
  top.append(el("h2", "", "Чаты"), button("soc-btn primary", "+ Новый чат", () => pick(char)),
    button("soc-btn", "+ Группа", () => openGroupModal({ char })));
  const list = el("div", "soc-card");
  list.append(el("p", "soc-muted", "Загружаю…"));
  host.append(top, list);

  let chats = null;
  let reads = null;
  function draw() {
    if (!chats || !reads) return;
    const at = (c) => c.lastAt?.toMillis() ?? Date.now();
    const mine = chats.filter((c) => c.members.includes(char.id)).sort((a, b) => at(b) - at(a));
    list.textContent = "";
    if (!mine.length) list.append(el("p", "soc-muted", "Чатов пока нет."));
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
  return () => { offChats(); offReads(); };
}

function pick(char) {
  const { body, close } = openModal("Кому написать");
  allCharacters().filter((c) => c.id !== char.id).forEach((c) => {
    const row = button("soc-chat-row", "", () => { close(); openWith(c.id); });
    row.append(avatarEl(c), el("span", "soc-chat-text", c.name));
    body.append(row);
  });
}

function renderChat(host, char, otherId, isStale, groupId) {
  const other = groupId ? { name: "Группа" } : charById(otherId) || gone;
  const title = el("h2", "", other.name);
  let info = null;
  const settings = button("soc-btn hidden", "⚙ Участники", () => openGroupModal({ char, id: groupId, info }));
  const top = el("div", "soc-feed-top");
  top.append(button("soc-btn", "← Чаты", () => navigate("chats")), title, settings);
  const older = button("soc-btn hidden", "Показать раньше", null);
  const box = el("div", "soc-msgs");
  const ta = document.createElement("textarea");
  ta.className = "soc-repost-ta";
  ta.rows = 2;
  ta.maxLength = 2000;
  ta.placeholder = "Сообщение… (Enter отправить, Shift+Enter новая строка)";
  const send = button("soc-btn primary", "Отправить", null);
  send.disabled = true;
  const err = el("div", "soc-cm-err");
  const photo = button("soc-btn", "📷 Фото", async () => {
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
  host.append(top, older, box, ta, err, send, photo);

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
  // название и состав группы обновляются вживую; если удалили из группы, база закрывает доступ
  const offInfo = groupId ? api.watchChat(groupId, (v) => {
    info = v;
    title.textContent = v.name;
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
