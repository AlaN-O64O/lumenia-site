// Ссылки «Править» и «Удалить» под записью. Общие для лора, доп. сведений и отношений.
import { el } from "../../lib/dom.js";

// editHref — куда ведёт «Править»; remove() — удаляет запись из базы; backHref — куда вернуться после удаления
export function entryActions({ editHref, confirmText, remove, backHref }) {
  const act = el("div", "t-actions");

  const edit = el("a", "muted", "Править");
  edit.href = editHref;

  const del = el("a", "muted", "Удалить");
  del.onclick = async () => {
    if (!confirm(confirmText)) return;
    try {
      await remove();
      location.href = backHref;
    } catch (err) {
      alert("Не удалось удалить: " + err.message);
    }
  };

  act.append(edit, del);
  return act;
}
