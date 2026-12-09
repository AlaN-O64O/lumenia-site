// Окно группы: создание (без id) или участники и настройки (id + info из базы).
// В группу можно добавить только тех, с кем ВЗАИМНО подписаны: остальные в списке не появляются.
import { el } from "../../../js/lib/dom.js";
import { pickFiles, uploadImage } from "../../../js/lib/cloudinary.js";
import { charById, allCharacters } from "../characters.js";
import { ctx } from "../state.js";
import { navigate } from "../router.js";
import { openModal } from "./modal.js";
import { followingIds, followerIds } from "../relations.js";
import * as api from "../chats.js";

export function openGroupModal({ char, id, info }) {
  const { body, close } = openModal(id ? "Участники и настройки" : "Новая группа");
  const admin = !id || info.adminUids.includes(ctx.me.uid);
  let avatar = info?.avatar || "";
  const button = (text, onclick) => { const b = el("button", "soc-btn", text); b.type = "button"; b.onclick = onclick; return b; };
  const err = el("div", "soc-cm-err");
  const run = async (fn) => {
    err.textContent = "";
    try { await fn(); } catch (e) { console.error(e); err.textContent = "Не получилось: " + (e.code || e.message); }
  };

  const name = el("input", "soc-search");
  name.maxLength = 60;
  name.placeholder = "Название группы";
  name.value = info?.name || "";
  name.disabled = !admin;
  body.append(name);
  if (admin) {
    const ava = button(avatar ? "Сменить аватарку" : "Выбрать аватарку", () => run(async () => {
      const files = await pickFiles(false);
      if (!files.length) return;
      ava.textContent = "Загружаю…";
      avatar = await uploadImage(files[0], "avatar");
      ava.textContent = "Аватарка выбрана";
    }));
    body.append(ava, el("p", "soc-muted", "Добавить можно только тех, с кем вы подписаны друг на друга."));
  }

  const listBox = el("div");
  listBox.append(el("p", "soc-muted", "Загружаю список…"));
  body.append(listBox);
  const rows = [];

  // Список: галочка «в группе» и галочка «админ»
  Promise.all([followingIds(char.id), followerIds(char.id)]).then(([a, b]) => {
    const back = new Set(b);
    const mutual = new Set(a.filter((x) => back.has(x)));
    const inGroup = new Set(info?.members || []);
    listBox.textContent = "";
    const list = allCharacters().filter((c) => c.id !== char.id && (inGroup.has(c.id) || (admin && mutual.has(c.id))));
    if (!list.length) listBox.append(el("p", "soc-muted", "Пока некого добавить: нужна взаимная подписка."));
    list.forEach((c) => {
      const row = el("div", "soc-chat-row");
      const box = (checked) => { const i = document.createElement("input"); i.type = "checkbox"; i.checked = checked; i.disabled = !admin; return i; };
      const inside = box(inGroup.has(c.id));
      const boss = box(!!info?.admins.includes(c.id));
      const label = el("label", "soc-chat-text");
      const line = el("span");
      line.append(inside, " " + c.name);
      label.append(line);
      row.append(label);
      if (id) { const l = el("label", "soc-muted"); l.append(boss, " админ"); row.append(l); }
      listBox.append(row);
      rows.push({ c, inside, boss });
    });
  }).catch((e) => { console.error(e); listBox.textContent = "Не удалось загрузить: " + (e.code || e.message); });

  const save = () => run(async () => {
    const title = name.value.trim();
    const picked = rows.filter((r) => r.inside.checked).map((r) => r.c.id);
    if (!title || !picked.length) { err.textContent = "Нужно название и хотя бы один участник."; return; }
    const me = ctx.me.uid;
    if (!id) {
      const r = await api.createGroup({ creator: char, ownerUid: me, ids: picked, name: title, avatar });
      close();
      if (r.failed.length) alert("Не удалось добавить: " + r.failed.join(", ") + ". Нужна взаимная подписка.");
      navigate("chats", { group: r.id, me: char.id });
      return;
    }
    const keep = info.members.filter((i) => i === char.id || picked.includes(i));
    const admins = rows.filter((r) => r.inside.checked && r.boss.checked).map((r) => r.c.id);
    if (info.admins.includes(char.id)) admins.push(char.id);
    const names = (ids) => ids.map((i) => charById(i)?.name || "персонаж").join(", ");
    const added = picked.filter((i) => !info.members.includes(i));
    const removed = info.members.filter((i) => !keep.includes(i));
    const sameAdmins = [...admins].sort().join() === [...info.admins].sort().join();
    const what = [];
    if (removed.length) what.push("удалил(а): " + names(removed));
    if (title !== info.name) what.push("переименовал(а) чат в «" + title + "»");
    if (!sameAdmins) what.push("изменил(а) админов");
    const cur = { members: keep, memberUids: info.memberUids };
    if (what.length || !added.length || avatar !== (info.avatar || "")) {
      await api.changeGroup(id, char.id, me, { name: title, avatar, members: keep, admins },
        char.name + " " + (what.join("; ") || "изменил(а) настройки группы"));
      cur.memberUids = api.uidsOf(keep);
    }
    for (const nid of added) await api.addMember(id, char, me, cur, nid);
    close();
  });

  if (admin) body.append(button(id ? "Сохранить" : "Создать", save));
  if (id) {
    body.append(button("Выйти из группы", () => run(async () => {
      const members = info.members.filter((i) => i !== char.id);
      const admins = info.admins.filter((i) => i !== char.id);
      if (!admins.length && members.length) { err.textContent = "Сначала назначьте другого админа и сохраните."; return; }
      if (!confirm("Выйти из группы?")) return;
      await api.changeGroup(id, char.id, ctx.me.uid, { members, admins }, char.name + " вышел(а)");
      close();
      navigate("chats");
    })));
  }
  body.append(err);
}