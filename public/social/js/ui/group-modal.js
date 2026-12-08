// Окно группы: создание (без id) или участники и настройки (id + info из базы).
import { el } from "../../../js/lib/dom.js";
import { pickFiles, uploadImage } from "../../../js/lib/cloudinary.js";
import { charById, allCharacters } from "../characters.js";
import { ctx } from "../state.js";
import { navigate } from "../router.js";
import { openModal } from "./modal.js";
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
    body.append(ava);
  }

  // Список: галочка «в группе» и галочка «админ»
  const rows = [];
  allCharacters().filter((c) => c.id !== char.id && (admin || info.members.includes(c.id))).forEach((c) => {
    const row = el("div", "soc-chat-row");
    const box = (checked) => { const i = document.createElement("input"); i.type = "checkbox"; i.checked = checked; i.disabled = !admin; return i; };
    const inside = box(!!info?.members.includes(c.id));
    const boss = box(!!info?.admins.includes(c.id));
    const label = el("label", "soc-chat-text");
    const line = el("span");
    line.append(inside, " " + c.name);
    label.append(line);
    row.append(label);
    if (id) { const l = el("label", "soc-muted"); l.append(boss, " админ"); row.append(l); }
    body.append(row);
    rows.push({ c, inside, boss });
  });

  const save = () => run(async () => {
    const title = name.value.trim();
    const picked = rows.filter((r) => r.inside.checked).map((r) => r.c.id);
    if (!title || !picked.length) { err.textContent = "Нужно название и хотя бы один участник."; return; }
    const me = ctx.me.uid;
    if (!id) {
      const newId = await api.createGroup({ creator: char, ownerUid: me, ids: picked, name: title, avatar });
      close();
      navigate("chats", { group: newId, me: char.id });
      return;
    }
    const members = [char.id, ...picked];
    const admins = rows.filter((r) => r.inside.checked && r.boss.checked).map((r) => r.c.id);
    if (info.admins.includes(char.id)) admins.push(char.id);
    const names = (ids) => ids.map((i) => charById(i)?.name || "персонаж").join(", ");
    const added = members.filter((i) => !info.members.includes(i));
    const removed = info.members.filter((i) => !members.includes(i));
    const what = [];
    if (added.length) what.push("добавил(а): " + names(added));
    if (removed.length) what.push("удалил(а): " + names(removed));
    if (title !== info.name) what.push("переименовал(а) чат в «" + title + "»");
    await api.changeGroup(id, char.id, me, { name: title, avatar, members, admins },
      char.name + " " + (what.join("; ") || "изменил(а) настройки группы"));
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
