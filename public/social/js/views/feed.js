// ЭТАП 1 заменит этот файл настоящей лентой. Пока заглушка.
import { el } from "../../../js/lib/dom.js";
import { currentChar } from "../state.js";

export function renderFeed(host) {
  const c = currentChar();
  const card = el("div", "soc-card");
  card.append(el("h2", "", "Лента"));
  card.append(el("p", "soc-muted", c
    ? "Вы пишете от лица: " + c.name + ". Посты появятся на этапе 1."
    : "У вас пока нет персонажей. Когда он появится на основном сайте, он появится и здесь."));
  host.append(card);
}
