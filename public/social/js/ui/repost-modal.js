// Окно репоста: необязательный комментарий и кнопка «Репостнуть». Репост пишется от текущего персонажа.
import { el } from "../../../js/lib/dom.js";
import { createRepost, MAX_TEXT } from "../posts.js";
import { openModal } from "./modal.js";

// post = пост, под которым нажали 🔁; onDone(новыйРепост)
export function openRepostModal({ post, char, me, onDone }) {
  const { body, close } = openModal("Репост");
  body.append(el("p", "soc-muted", "От лица: " + char.name));
  const ta = document.createElement("textarea");
  ta.className = "soc-repost-ta";
  ta.maxLength = MAX_TEXT;
  ta.rows = 3;
  ta.placeholder = "Добавить комментарий (необязательно)";
  const err = el("div", "soc-cm-err");
  const bar = el("div", "soc-cm-bar");
  const cancel = el("button", "soc-btn", "Отмена");
  cancel.type = "button";
  cancel.onclick = close;
  const send = el("button", "soc-btn primary", "Репостнуть");
  send.type = "button";
  bar.append(el("span", "soc-spacer"), cancel, send);
  body.append(ta, err, bar);
  ta.focus();

  send.onclick = async () => {
    send.disabled = true;
    err.textContent = "";
    try {
      const np = await createRepost({ char, ownerUid: me.uid, post, text: ta.value.trim() });
      close();
      onDone(np);
    } catch (e) {
      console.error(e);
      err.textContent = e.code === "permission-denied" ? "Нет прав: проверь правила Firestore."
        : e.code === "not-found" ? "Оригинал уже удалён."
        : "Не получилось: " + (e.code || e.message);
      send.disabled = false;
    }
  };
}
