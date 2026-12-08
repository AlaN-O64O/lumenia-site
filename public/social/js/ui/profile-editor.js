// Окно «Изменить аватарку и описание» (только для своих персонажей).
// Аватарка грузится в Cloudinary и действует только в соцсети.
import { el } from "../../../js/lib/dom.js";
import { pickFiles, uploadImage } from "../../../js/lib/cloudinary.js";
import { saveProfile, socAvatarOf, MAX_BIO } from "../profiles.js";
import { avatarEl } from "./avatar.js";
import { openModal } from "./modal.js";

export function openProfileEditor(char, me) {
  const { body, close } = openModal("Аватарка и описание");
  let avatar = socAvatarOf(char);          // "" = берётся аватарка персонажа с основного сайта
  let busy = false;

  const preview = el("div", "soc-editor-ava");
  const drawPreview = () => {
    preview.textContent = "";
    preview.append(avatarEl({ name: char.name, avatar: avatar || char.baseAvatar || "" }, true));
  };
  drawPreview();

  const status = el("div", "soc-muted soc-status");
  const pick = el("button", "soc-btn", "Выбрать картинку");
  pick.type = "button";
  const reset = el("button", "soc-btn", "Вернуть как на сайте");
  reset.type = "button";
  const row = el("div", "soc-editor-row");
  row.append(pick, reset);

  const ta = document.createElement("textarea");
  ta.className = "soc-repost-ta";
  ta.maxLength = MAX_BIO;
  ta.rows = 4;
  ta.placeholder = "Описание персонажа в соцсети";
  ta.value = char.bio || "";
  const count = el("span", "soc-muted soc-counter");
  const sync = () => { count.textContent = ta.value.length + " / " + MAX_BIO; };
  ta.addEventListener("input", sync);
  sync();

  const err = el("div", "soc-cm-err");
  const bar = el("div", "soc-cm-bar");
  const cancel = el("button", "soc-btn", "Отмена");
  cancel.type = "button";
  cancel.onclick = close;
  const save = el("button", "soc-btn primary", "Сохранить");
  save.type = "button";
  bar.append(count, el("span", "soc-spacer"), cancel, save);
  body.append(preview, row, status, ta, err, bar);

  pick.onclick = async () => {
    const files = await pickFiles(false);
    if (!files.length || busy) return;
    busy = true;
    pick.disabled = save.disabled = true;
    status.textContent = "Загружаю…";
    try {
      avatar = await uploadImage(files[0], "avatar");
      drawPreview();
      status.textContent = "";
    } catch (e) {
      status.textContent = "Ошибка загрузки: " + e.message;
    }
    busy = false;
    pick.disabled = save.disabled = false;
  };
  reset.onclick = () => { avatar = ""; drawPreview(); };

  save.onclick = async () => {
    if (busy) return;
    busy = true;
    save.disabled = true;
    err.textContent = "";
    try {
      await saveProfile({ char, ownerUid: me.uid, avatar, bio: ta.value.trim() });
      close();
    } catch (e) {
      console.error(e);
      err.textContent = e.code === "permission-denied"
        ? "Нет прав: проверь, что правила Firestore для соцсети опубликованы."
        : "Не сохранилось: " + (e.code || e.message);
      busy = false;
      save.disabled = false;
    }
  };
}
