// Окна чатов: карточка собеседника, профиль группы (участники, приглашения), создание группы, просмотр фото.
import { el } from "../../../js/lib/dom.js";
import { pickFiles, uploadImage } from "../../../js/lib/cloudinary.js";
import { charById, allCharacters } from "../characters.js";
import { ctx } from "../state.js";
import { navigate } from "../router.js";
import { openModal } from "./modal.js";
import { avatarEl, avatarOnline } from "./avatar.js";
import { shown, aliasOf, saveAlias } from "../aliases.js";
import { track, isOnline, statusText } from "../presence.js";
import * as rel from "../relations.js";
import * as api from "../chats.js";

const gone = { name: "Персонаж удалён", avatar: "" };
const button = (cls, text, onclick) => { const b = el("button", cls, text); b.type = "button"; b.onclick = onclick; return b; };
const errBox = () => el("div", "soc-cm-err");
const area = (rows, max, ph) => {
  const t = document.createElement("textarea");
  t.className = "soc-repost-ta";
  t.rows = rows;
  t.maxLength = max;
  t.placeholder = ph;
  return t;
};
const statusLine = (c) => {
  const s = el("div", "soc-muted");
  track(s, (n) => { n.textContent = c ? statusText(c) : ""; n.classList.toggle("soc-online", !!c && isOnline(c)); });
  return s;
};

export function viewImage(url) {
  const { body } = openModal("Фото");
  const img = document.createElement("img");
  img.src = url;
  img.className = "soc-bigimg";
  body.append(img);
}

// ---- Карточка собеседника: профиль + имя и фото «только для меня» ----
export function openContact({ other, onChange }) {
  if (!other || !other.id) return;
  const { body, close } = openModal("Собеседник");
  const a = aliasOf(other.id);
  let photo = a.avatar;
  const err = errBox();

  const head = el("div", "soc-info-head");
  const avaBox = el("button", "soc-linkbtn");
  avaBox.type = "button";
  const drawAva = () => {
    avaBox.textContent = "";
    avaBox.append(avatarOnline({ ...other, avatar: photo || other.avatar }, true));
  };
  avaBox.onclick = () => { const u = photo || other.avatar; if (u) viewImage(u); };
  drawAva();
  head.append(avaBox, el("h2", "", shown(other).name), statusLine(other));
  if (other.title) head.append(el("div", "soc-muted", other.title));
  body.append(head, button("soc-btn primary soc-wide", "Открыть профиль персонажа", () => { close(); navigate("profile", { char: other.id }); }));

  body.append(el("h3", "soc-sect", "Только для меня"));
  body.append(el("p", "soc-muted", "Имя и фото ниже видишь только ты и только в чатах. Настоящее имя: " + other.name));
  const input = el("input", "soc-search");
  input.maxLength = 60;
  input.placeholder = other.name;
  input.value = a.name;
  const pic = button("soc-btn", "Выбрать фото", async () => {
    try {
      const f = await pickFiles(false);
      if (!f.length) return;
      pic.textContent = "Загружаю…";
      photo = await uploadImage(f[0], "avatar");
      drawAva();
    } catch (e) { err.textContent = e.message; }
    pic.textContent = "Выбрать фото";
  });
  const save = async (name, ph) => {
    err.textContent = "";
    try { await saveAlias(ctx.me.uid, other.id, name, ph); close(); if (onChange) onChange(); }
    catch (e) { console.error(e); err.textContent = "Не получилось: " + (e.code || e.message); }
  };
  const row = el("div", "soc-editor-row");
  row.append(pic,
    button("soc-btn primary", "Сохранить", () => save(input.value.trim(), photo)),
    button("soc-btn", "Сбросить", () => save("", "")));
  body.append(input, row, err);
}

// ---- Новая группа ----
export function openGroupCreate({ char }) {
  const { body, close } = openModal("Новая группа");
  let avatar = "";
  const err = errBox();
  const name = el("input", "soc-search");
  name.maxLength = 60;
  name.placeholder = "Название группы";
  const about = area(2, 300, "Описание (необязательно)");
  const pic = button("soc-btn", "Выбрать фото группы", async () => {
    try {
      const f = await pickFiles(false);
      if (!f.length) return;
      pic.textContent = "Загружаю…";
      avatar = await uploadImage(f[0], "avatar");
      pic.textContent = "Фото выбрано";
    } catch (e) { pic.textContent = "Выбрать фото группы"; err.textContent = e.message; }
  });
  const go = button("soc-btn primary", "Создать", async () => {
    const title = name.value.trim();
    if (!title) { err.textContent = "Нужно название."; return; }
    go.disabled = true;
    try {
      const id = await api.createGroup({ creator: char, ownerUid: ctx.me.uid, name: title, avatar, about: about.value.trim() });
      close();
      navigate("chats", { group: id, me: char.id });
    } catch (e) { console.error(e); err.textContent = "Не получилось: " + (e.code || e.message); go.disabled = false; }
  });
  body.append(name, about, pic, go, err);
}

// ---- Профиль группы ----
export function openGroupInfo({ char, id }) {
  const { body, close } = openModal("Группа");
  const err = errBox();
  let g = null;
  const off = api.watchChat(id, (v) => {
    if (!body.isConnected) { off(); return; }
    if (v) { g = v; render(); }
  }, () => close());

  function render() {
    body.textContent = "";
    const admin = g.adminUids.includes(ctx.me.uid);
    const nameOf = (cid) => (charById(cid) ? shown(charById(cid)) : gone).name;
    const run = async (fn) => {
      err.textContent = "";
      try { await fn(); } catch (e) { console.error(e); err.textContent = "Не получилось: " + (e.code || e.message); }
    };
    const post = (data, text) => run(() => api.changeGroup(id, char.id, ctx.me.uid, data, char.name + " " + text));

    const head = el("div", "soc-info-head");
    const pic = el("button", "soc-linkbtn");
    pic.type = "button";
    pic.append(avatarEl(g, true));
    pic.onclick = () => { if (g.avatar) viewImage(g.avatar); };
    head.append(pic, el("h2", "", g.name));
    if (g.about) head.append(el("p", "soc-bio", g.about));
    head.append(el("div", "soc-muted", "Участников: " + g.members.length));
    body.append(head);

    if (admin) {
      const row = el("div", "soc-editor-row");
      row.append(
        button("soc-btn", "Сменить фото", () => run(async () => {
          const f = await pickFiles(false);
          if (!f.length) return;
          await post({ avatar: await uploadImage(f[0], "avatar") }, "сменил(а) фото группы");
        })),
        button("soc-btn", "Название и описание", () => {
          const m = openModal("О группе");
          const name = el("input", "soc-search");
          name.maxLength = 60;
          name.value = g.name;
          const about = area(3, 300, "Описание группы");
          about.value = g.about || "";
          const e2 = errBox();
          m.body.append(name, about, button("soc-btn primary", "Сохранить", async () => {
            const t = name.value.trim();
            if (!t) { e2.textContent = "Нужно название."; return; }
            // ничего не поменяли — нечего и записывать (служебная запись без изменения группы базой не принимается)
            if (t === g.name && about.value.trim() === (g.about || "")) { m.close(); return; }
            try {
              await api.changeGroup(id, char.id, ctx.me.uid, { name: t, about: about.value.trim() }, char.name + " обновил(а) данные группы");
              m.close();
            } catch (e) { console.error(e); e2.textContent = "Не получилось: " + (e.code || e.message); }
          }), e2);
        }));
      body.append(row, button("soc-btn primary soc-wide", "+ Добавить участника", () => openAddPicker(char, id, g)));
    }

    body.append(el("h3", "soc-sect", "Участники"));
    g.members.forEach((mid) => {
      const c = charById(mid);
      const isBoss = g.admins.includes(mid);
      const row = el("div", "soc-member");
      const main = button("soc-chat-row", "", () => { close(); navigate("profile", { char: mid }); });
      const text = el("span", "soc-chat-text");
      text.append(el("b", "", nameOf(mid) + (isBoss ? " · админ" : "")), statusLine(c));
      main.append(c ? avatarOnline(shown(c)) : avatarEl(gone), text);
      row.append(main);
      if (admin && mid !== char.id) {
        row.append(
          button("soc-mini", isBoss ? "Снять админа" : "Сделать админом", () => {
            if (isBoss && g.admins.length <= 1) return;
            post({ admins: isBoss ? g.admins.filter((x) => x !== mid) : [...g.admins, mid] },
              (isBoss ? "снял(а) админа: " : "назначил(а) админом: ") + nameOf(mid));
          }),
          button("soc-mini danger", "Удалить", () => {
            if (!confirm("Удалить из группы: " + nameOf(mid) + "?")) return;
            post({ members: g.members.filter((x) => x !== mid), admins: g.admins.filter((x) => x !== mid) }, "удалил(а): " + nameOf(mid));
          }));
      }
      body.append(row);
    });

    body.append(button("soc-btn danger soc-wide", "Выйти из группы", () => run(async () => {
      const members = g.members.filter((i) => i !== char.id);
      const admins = g.admins.filter((i) => i !== char.id);
      if (!admins.length && members.length) { err.textContent = "Сначала назначь другого админа."; return; }
      if (!confirm("Выйти из группы?")) return;
      await api.changeGroup(id, char.id, ctx.me.uid, { members, admins }, char.name + " вышел(а)");
      off();
      close();
      navigate("chats");
    })), err);
  }
}

// ---- Кого добавить: взаимные подписчики сразу, остальным приглашение; тем, кто в ЧС, нельзя ----
function openAddPicker(char, id, g) {
  const { body } = openModal("Добавить в группу");
  const cur = { members: [...g.members], memberUids: [...g.memberUids] };
  body.append(el("p", "soc-muted", "Взаимные подписчики добавляются сразу. Остальным уйдёт приглашение в личный чат."));
  const search = el("input", "soc-search");
  search.placeholder = "Найти персонажа…";
  const box = el("div");
  box.append(el("p", "soc-muted", "Загружаю…"));
  body.append(search, box);

  Promise.all([rel.followingIds(char.id), rel.followerIds(char.id), rel.blockedIds(char.id), rel.blockerIds(char.id)])
    .then(([a, b, mineBl, theirBl]) => {
      const back = new Set(b);
      const mutual = new Set(a.filter((x) => back.has(x)));
      const hidden = new Set([...mineBl, ...theirBl]);
      const list = allCharacters().filter((c) => c.id !== char.id && !g.members.includes(c.id) && !hidden.has(c.id));
      const draw = () => {
        const f = search.value.trim().toLowerCase();
        box.textContent = "";
        const shownList = list.filter((c) => !f || c.name.toLowerCase().includes(f));
        if (!shownList.length) box.append(el("p", "soc-muted", "Некого добавить."));
        shownList.forEach((c) => {
          const row = el("div", "soc-member");
          const t = el("span", "soc-chat-text");
          t.append(el("b", "", c.name), el("span", "soc-muted", mutual.has(c.id) ? "взаимная подписка" : "по приглашению"));
          const label = mutual.has(c.id) ? "Добавить" : "Пригласить";
          const btn = button("soc-btn primary", label, async () => {
            btn.disabled = true;
            try {
              if (mutual.has(c.id)) { await api.addMember(id, char, ctx.me.uid, cur, c.id); btn.textContent = "Добавлен(а)"; }
              else { await api.inviteToGroup({ groupId: id, groupName: g.name, actor: char, target: c, uid: ctx.me.uid }); btn.textContent = "Приглашение отправлено"; }
            } catch (e) {
              console.error(e);
              btn.disabled = false;
              alert(e.code === "permission-denied" ? "Нельзя: возможно, персонаж добавил тебя в чёрный список." : "Не получилось: " + (e.message || e.code));
            }
          });
          row.append(el("span", "soc-chat-row"), t, btn);
          row.firstChild.append(avatarOnline(c));
          row.firstChild.after(t);
          box.append(row);
        });
      };
      search.addEventListener("input", draw);
      draw();
    })
    .catch((e) => { console.error(e); box.textContent = "Не удалось загрузить: " + (e.code || e.message); });
}