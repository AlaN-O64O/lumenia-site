// Простое всплывающее окно: затемнение, заголовок, крестик. Закрывается по Esc и по клику на фон.
import { el } from "../../../js/lib/dom.js";

export function openModal(title) {
  const back = el("div", "soc-modal-back");
  const box = el("div", "soc-modal");
  const head = el("div", "soc-modal-head");
  head.append(el("h3", "", title));
  const x = el("button", "soc-post-del", "✕");
  x.type = "button";
  x.title = "Закрыть";
  head.append(x);
  const body = el("div", "soc-modal-body");
  box.append(head, body);
  back.append(box);
  document.body.append(back);

  const onKey = (e) => { if (e.key === "Escape") close(); };
  function close() {
    document.removeEventListener("keydown", onKey);
    back.remove();
  }
  x.onclick = close;
  back.addEventListener("mousedown", (e) => { if (e.target === back) close(); });
  document.addEventListener("keydown", onKey);
  return { body, close };
}
