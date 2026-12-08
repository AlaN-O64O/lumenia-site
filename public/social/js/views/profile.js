// ЭТАП 3 заменит этот файл настоящим профилем (подписчики, посты, репосты). Пока заглушка:
// показывает персонажа (по ?char=ID или текущего) и подтверждает, что переключение работает.
import { el } from "../../../js/lib/dom.js";
import { charById } from "../characters.js";
import { currentChar, mineChars } from "../state.js";
import { avatarEl } from "../ui/avatar.js";

export function renderProfile(host, { params }) {
  const c = params.char ? charById(params.char) : currentChar();
  const card = el("div", "soc-card");
  if (!c) {
    card.append(el("h2", "", "Профиль"));
    card.append(el("p", "soc-muted", params.char
      ? "Такой персонаж не найден (возможно, он в архиве)."
      : "У вас пока нет персонажей."));
    host.append(card);
    return;
  }
  const head = el("div", "soc-profile-head");
  const info = el("div");
  info.append(el("h2", "", c.name));
  if (c.title) info.append(el("div", "soc-muted", c.title));
  head.append(avatarEl(c, true), info);
  card.append(head);
  const mine = mineChars().some((m) => m.id === c.id);
  card.append(el("p", "soc-muted", (mine ? "Это ваш персонаж. " : "") + "Полный профиль появится на этапе 3."));
  host.append(card);
}
