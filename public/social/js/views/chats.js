// Раздел «Чаты»: список и заявки (?view=chats), личный чат (&with=ID&me=ID), группа (&group=ID&me=ID).
import { el } from "../../../js/lib/dom.js";
import { pickFiles, uploadImage } from "../../../js/lib/cloudinary.js";
import { charById, allCharacters } from "../characters.js";
import { ctx, currentChar } from "../state.js";
import { navigate, rerender } from "../router.js";
import { avatarEl, avatarOnline } from "../ui/avatar.js";
import { openModal } from "../ui/modal.js";
import { timeAgo } from "../ui/time.js";
import { shown } from "../aliases.js";
import { track, isOnline, statusText } from "../presence.js";
import { openGroupCreate, openGroupInfo, openContact, viewImage } from "../ui/chat-info.js";
import * as api from "../chats.js";

const gone = { name: "Персонаж удалён", avatar: "" };
const who = (id) => (charById(id) ? shown(charById(id)) : gone);
const svg = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>";
const ICON = {
  back: svg('<path d="M19 12H5M12 19l-7-7 7-7"/>'),
  send: svg('<path d="M22 2 11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>'),
  image: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>')
};
const button = (cls, text, onclick) => { const b = el("button", cls, text); b.type = "button"; b.onclick = onclick; return b; };
const roundBtn = (cls, icon, title, onclick) => { const b = el("button", "soc-round " + cls); b.type = "button"; b.title = title; b.innerHTML = icon; b.onclick = onclick; return b; };
const openWith = (id) => navigate("chats", { with: id, me: currentChar().id });
const errText = (e) => e.code === "permission-denied" ? "нет прав (возможно, тебя добавили в чёрный список)" : (e.code || e.message);

// Возвращает функцию «отписаться», роутер вызовет её при уходе из раздела
export function renderChats(host, { params, isStale }) {
  const char = currentChar();
  if (!char) { host.append(el("p", "soc-muted", "Нужен персонаж.")); return; }
  if (params.group && params.me === char.id) return renderChat(host, char, { groupId: params.group }, isStale);
  if (params.with && params.me === char.id && params.with !== char.id) return renderDm(host, char, params.with, isStale);
  return renderList(host, char);
}

// ---- Список чатов и входящие заявки ----
function renderList(host, char) {
  const top = el("div", "soc-feed-top");
  top.append(el("h2", "", "Чаты"), button("soc-btn primary", "+ Новый чат", () => pick(char)),
    button("soc-btn", "+ Группа", () => openGroupCreate({ char })));
  const reqBox = el("div");
  const list = el("div", "soc-card");
  list.append(el("p", "soc-muted", "Загружаю…"));
  host.append(top, reqBox, list);

  let chats = null;
  let reads = null;
  const isReq = (c) => c.type === "dm" && c.state === "pending" && c.initiator !== char.id && c.members.includes(char.id);

  const answer = async (c, ok) => {
    try { await api.answerDm(c, char, ok); } catch (e) { console.error(e); alert("Не получилось: " + errText(e)); }
  };
  function drawReq() {
    reqBox.textContent = "";
    const reqs = (chats || []).filter(isReq);
    if (!reqs.length) return;
    const card = el("div", "soc-card");
    card.style.marginBottom = "12px";
    card.append(el("b", "", "Заявки на чат: " + reqs.length));
    reqs.forEach((c) => {
      const from = who(c.initiator);
      const row = el("div", "soc-req");
      const text = el("span", "soc-chat-text");
      const last = c.lastMessage && c.lastMessage.text;
      text.append(el("b", "", from.name), el("span", "soc-muted", "хочет написать" + (last ? " · «" + last + "»" : "")));
      row.append(avatarEl(from), text,
        button("soc-btn primary", "Принять", () => answer(c, true)),
        button("soc-btn", "Отклонить", () => answer(c, false)));
      card.append(row);
    });
    reqBox.append(card);
  }
  function draw() {
    if (!chats) return;
    drawReq();
    if (!reads) return;
    const at = (c) => c.lastAt?.toMillis() ?? Date.now();
    const mine = chats.filter((c) => c.members.includes(char.id) && !isReq(c)).sort((a, b) => at(b) - at(a));
    list.textContent = "";
    if (!mine.length) list.append(el("p", "soc-muted", "Чатов пока нет. Нажми «+ Новый чат»: новому собеседнику сначала уйдёт заявка."));
    mine.forEach((c) => {
      const group = c.type === "group";
      const otherId = group ? null : c.members.find((m) => m !== char.id);
      const other = group ? c : who(otherId);
      const row = button("soc-chat-row", "", () => group ? navigate("chats", { group: c.id, me: char.id }) : openWith(otherId));
      const text = el("span", "soc-chat-text");
      const state = c.state || "active";
      let sub = (c.lastMessage && c.lastMessage.text) || "Сообщений пока нет";
      if (!group && state === "pending") sub = "Заявка отправлена";
      if (!group && state === "declined") sub = c.initiator === char.id ? "Заявка отклонена" : "Заявка отклонена";
      text.append(el("b", "", other.name), el("span", "soc-muted", sub));
      row.append(group ? avatarEl(other) : avatarOnline(other), text, el("span", "soc-muted", c.lastAt ? timeAgo(c.lastAt) : ""));
      const from = c.lastMessage && c.lastMessage.charId;
      if (from && from !== char.id && at(c) > (reads.get(c.id) || 0)) row.append(el("span", "soc-unread"));
      list.append(row);
    });
  }
  const offChats = api.watchChats(ctx.me.uid, (v) => { chats = v; draw(); });
  const offReads = api.watchReads(char.id, ctx.me.uid, (v) => { reads = v; draw(); });
  return () => { offChats(); offReads(); };
}

function pick(char) {
  const { body, close } = openModal("Кому написать");
  body.append(el("p", "soc-muted", "С новым собеседником чат откроется, когда владелец персонажа примет заявку."));
  const search = el("input", "soc-search");
  search.placeholder = "Найти персонажа…";
  const box = el("div");
  body.append(search, box);
  const draw = () => {
    const f = search.value.trim().toLowerCase();
    box.textContent = "";
    allCharacters().filter((c) => c.id !== char.id && (!f || shown(c).name.toLowerCase().includes(f))).forEach((c) => {
      const row = button("soc-chat-row", "", () => { close(); openWith(c.id); });
      row.append(avatarOnline(shown(c)), el("span", "soc-chat-text", shown(c).name));
      box.append(row);
    });
  };
  search.addEventListener("input", draw);
  draw();
}

// ---- Личный чат: сначала узнаём, есть ли чат; если нет, нужна заявка ----
function renderDm(host, char, otherId, isStale) {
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

  const open = (create) => { host.textContent = ""; inner = renderChat(host, char, { other, create }, isStale); };

  function drawGate(st) {
    const o = shown(other);
    card.textContent = "";
    card.append(avatarOnline(o, true), el("h2", "", o.name));
    if (st === "blocked") {
      card.append(el("p", "soc-muted", "Этот персонаж добавил тебя в чёрный список, написать ему нельзя."));
      return;
    }
    card.append(el("p", "soc-muted", "Чтобы написать этому персонажу, сначала нужно отправить заявку на чат. Её увидит владелец персонажа."));
    const err = el("div", "soc-cm-err");
    const ta = document.createElement("textarea");
    ta.className = "soc-repost-ta";
    ta.rows = 2;
    ta.maxLength = 200;
    ta.placeholder = "Пара слов для владельца (необязательно)";
    const send = button("soc-btn primary", "Отправить заявку", async () => {
      send.disabled = true;
      err.textContent = "";
      try {
        await api.requestDm(char, other, ctx.me.uid, ta.value.trim());
        if (!left && !isStale()) open(false);
      } catch (e) {
        console.error(e);
        err.textContent = "Не получилось: " + errText(e);
        send.disabled = false;
      }
    });
    card.append(ta, send, err);
  }

  api.getDmState(char, other, ctx.me.uid).then((st) => {
    if (left || isStale()) return;
    if (st === "chat") { open(false); return; }
    if (st === "free") { open(true); return; }
    drawGate(st);
  }).catch((e) => { console.error(e); card.textContent = "Не удалось проверить: " + (e.code || e.message); });
  return stop;
}

// ---- Окно чата: личный (other) или группа (groupId) ----
function renderChat(host, char, { groupId, other, create }, isStale) {
  const dm = !groupId;
  const head = el("div", "soc-chathead");
  const avaSlot = el("span");
  const nameEl = el("b", "", dm ? shown(other).name : "Группа");
  const sub = el("small", "soc-muted");
  const titles = el("span", "soc-chattitles");
  titles.append(nameEl, sub);
  const whoBtn = el("button", "soc-chatwho");
  whoBtn.type = "button";
  whoBtn.append(avaSlot, titles);
  if (dm) {
    avaSlot.append(avatarOnline(shown(other)));
    track(sub, (n) => { n.textContent = statusText(other); n.classList.toggle("soc-online", isOnline(other)); });
    whoBtn.onclick = () => openContact({ other, onChange: rerender });
  } else {
    whoBtn.onclick = () => openGroupInfo({ char, id: groupId });
  }
  head.append(roundBtn("", ICON.back, "К чатам", () => navigate("chats")), whoBtn);

  const older = button("soc-btn hidden", "Показать раньше", null);
  const box = el("div", "soc-msgs");
  const err = el("div", "soc-cm-err");
  const notice = el("div", "soc-notice hidden");
  const ta = document.createElement("textarea");
  ta.rows = 1;
  ta.maxLength = 2000;
  ta.placeholder = "Сообщение…";
  ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 140) + "px"; });
  const send = roundBtn("send", ICON.send, "Отправить (Enter)", null);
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
      err.textContent = "Не отправлено: " + errText(e);
    }
    photo.disabled = false;
  });
  const compose = el("div", "soc-compose");
  compose.append(photo, ta, send);
  const view = el("div", "soc-chatview");
  view.append(head, older, box, err, notice, compose);
  host.append(view);

  let chatId = "";
  let ready = false;       // чат определён и доступен
  let writable = true;     // в личном чате писать можно, только когда заявка принята
  let info = null;
  const syncInput = () => {
    const on = ready && writable;
    send.disabled = !on;
    photo.disabled = !on;
    ta.disabled = !on;
  };
  syncInput();

  // Состояние личного чата: заявка отправлена / пришла / отклонена
  const run = async (fn) => {
    err.textContent = "";
    try { await fn(); } catch (e) { console.error(e); err.textContent = "Не получилось: " + errText(e); }
  };
  function drawNotice() {
    notice.textContent = "";
    writable = true;
    if (dm && info) {
      const st = info.state || "active";
      const mine = info.initiator === char.id;
      const name = shown(other).name;
      if (st === "pending") {
        writable = false;
        if (mine) notice.append(el("span", "soc-muted", "Заявка отправлена. Писать можно после того, как " + name + " её примет."));
        else notice.append(el("span", "", name + " хочет написать тебе."),
          button("soc-btn primary", "Принять", () => run(() => api.answerDm({ id: chatId, initiator: info.initiator }, char, true))),
          button("soc-btn", "Отклонить", () => run(() => api.answerDm({ id: chatId, initiator: info.initiator }, char, false))));
      } else if (st === "declined") {
        writable = false;
        if (mine) notice.append(el("span", "soc-muted", "Заявку отклонили."),
          button("soc-btn primary", "Отправить снова", () => run(() => api.reRequest(chatId, char, other))));
        else notice.append(el("span", "soc-muted", "Заявка отклонена."),
          button("soc-btn primary", "Принять", () => run(() => api.answerDm({ id: chatId, initiator: info.initiator }, char, true))));
      }
    }
    notice.classList.toggle("hidden", !notice.firstChild);
    syncInput();
  }
  function onInfo(v) {
    if (!v) return;
    info = v;
    if (!dm) {
      nameEl.textContent = v.name;
      sub.textContent = "Участников: " + v.members.length;
      avaSlot.textContent = "";
      avaSlot.append(avatarEl(v));
    }
    drawNotice();
  }
  function onInfoError() {
    ready = false;
    box.textContent = "";
    err.textContent = dm ? "Чат недоступен." : "Ты больше не участник этого чата.";
    syncInput();
  }

  // Сообщения
  const all = new Map();             // id → документ: ничего не теряем, когда окно последних 50 сдвигается
  const time = (d) => d.data({ serverTimestamps: "estimate" }).createdAt.toMillis();
  const sorted = () => [...all.values()].sort((a, b) => time(a) - time(b));

  function inviteBlock(m, mine) {
    const inv = el("div", "soc-invite");
    inv.append(el("div", "", m.text));
    if (!mine && m.groupId) {
      const b = button("soc-btn primary", "Вступить в группу", async () => {
        b.disabled = true;
        try {
          if (!(await api.inviteExists(m.groupId, char.id))) { b.textContent = "Приглашение недействительно"; return; }
          await api.joinGroup(m.groupId, char, ctx.me.uid);
          navigate("chats", { group: m.groupId, me: char.id });
        } catch (e) {
          console.error(e);
          b.disabled = false;
          alert("Не получилось: " + errText(e));
        }
      });
      inv.append(b);
    }
    return inv;
  }

  function draw(toBottom) {
    box.textContent = "";
    sorted().forEach((d) => {
      const m = d.data({ serverTimestamps: "estimate" });
      if (m.type === "system") { box.append(el("div", "soc-msg-system soc-muted", m.text)); return; }
      const mine = m.charId === char.id;
      const item = el("div", "soc-msg" + (mine ? " mine" : ""));
      if (groupId && !mine) item.append(el("b", "", who(m.charId).name));
      if (m.type === "invite") {
        item.append(inviteBlock(m, mine));
      } else {
        if (m.image && m.image.startsWith("https://")) {
          const link = el("button", "soc-linkbtn");
          link.type = "button";
          link.onclick = () => viewImage(m.image);
          const img = document.createElement("img");
          img.src = m.image;
          img.alt = "";
          img.onload = () => { if (toBottom) box.scrollTop = box.scrollHeight; };
          link.append(img);
          item.append(link);
        }
        if (m.text) item.append(el("div", "", m.text));
      }
      item.append(el("small", "soc-muted", timeAgo(d.data().createdAt)));
      box.append(item);
    });
    if (toBottom) box.scrollTop = box.scrollHeight;
  }

  let off = null;
  let offInfo = null;
  let left = false;
  (async () => {
    try {
      chatId = groupId || (create ? await api.openDm(char, other) : api.dmId(char.id, other.id));
      if (left || isStale()) return;
      ready = true;
      syncInput();
      offInfo = api.watchChat(chatId, onInfo, onInfoError);
      let first = true;
      off = api.watchMessages(chatId, (docs) => {
        docs.forEach((d) => all.set(d.id, d));
        if (first) { older.classList.toggle("hidden", docs.length < 50); first = false; }
        draw(true);
        if (docs[0] && docs[0].data().charId !== char.id) api.markRead(chatId, char.id, ctx.me.uid);
      });
    } catch (e) {
      console.error(e);
      err.textContent = "Не удалось открыть чат: " + errText(e);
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
      err.textContent = "Не отправлено: " + errText(e);
    });
  };
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send.click(); } });
  return () => { left = true; if (off) off(); if (offInfo) offInfo(); };
}