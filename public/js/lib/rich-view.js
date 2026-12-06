// Показ готового HTML. Нужен DOMPurify на странице (тег <script> в <head>), поэтому отдельно от dom.js.
import { el } from "./dom.js";
import { cleanHtml } from "./sanitize.js";

// Готовый HTML анкеты/записи в «обёртке Quill» — так он выглядит так же, как в редакторе.
// Возвращает { wrap, body }: wrap вставляй на страницу, body — это сам текст.
export function richView(html) {
  const wrap = el("div", "ql-snow");
  const body = el("div", "ql-editor view-only");
  body.innerHTML = cleanHtml(html);
  wrap.append(body);
  return { wrap, body };
}
