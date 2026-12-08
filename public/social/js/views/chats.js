// ЭТАП 5 заменит этот файл настоящими чатами. Пока заглушка.
import { el } from "../../../js/lib/dom.js";

export function renderChats(host) {
  const card = el("div", "soc-card");
  card.append(el("h2", "", "Чаты"));
  card.append(el("p", "soc-muted", "Личные сообщения и группы появятся на этапах 5 и 6."));
  host.append(card);
}
