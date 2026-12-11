// Кнопки админа на странице персонажа: «Копировать анкету» (целиком, для дубля в ТГ-чате ролевой)
// и «Скачать арты». Берут ту версию, что открыта сейчас (state.view).
// В буфер кладём два варианта: HTML (Telegram при вставке сохраняет жирный, курсив, ссылки)
// и простой текст (для мест, где форматирование не понимают).
import { cleanHtml } from "../../lib/sanitize.js";
import { el, sleep } from "../../lib/dom.js";
import { versionOf } from "../../versions/engine.js";
import { state } from "./state.js";

// Экранирование для HTML: пользовательский текст не должен стать разметкой
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const WRAP = { B: "b", STRONG: "b", I: "i", EM: "i", U: "u", S: "s", STRIKE: "s", DEL: "s", CODE: "code" };

// Узел анкеты → упрощённый HTML: только b/i/u/s/code/a, переносы строк — символом \n
function simplify(node, ctx = { ol: 0 }) {
  if (node.nodeType === Node.TEXT_NODE) return esc(node.nodeValue);
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const tag = node.tagName;
  const inner = (c = ctx) => [...node.childNodes].map((n) => simplify(n, c)).join("");

  if (tag === "BR") return "\n";
  if (tag === "IMG" || tag === "SCRIPT" || tag === "STYLE") return "";
  if (WRAP[tag]) return "<" + WRAP[tag] + ">" + inner() + "</" + WRAP[tag] + ">";
  if (tag === "A") {
    const href = node.getAttribute("href") || "";
    return /^https?:\/\//i.test(href) ? '<a href="' + esc(href) + '">' + inner() + "</a>" : inner();
  }
  if (/^H[1-6]$/.test(tag)) return "\n<b>" + inner() + "</b>\n";
  if (tag === "OL" || tag === "UL") return inner({ ol: tag === "OL" ? 1 : 0 }) + "\n";
  if (tag === "LI") {
    // Quill 2 кладёт и маркированные списки в <ol>, отличая их атрибутом data-list="bullet"
    const bullet = node.getAttribute("data-list") === "bullet" || !ctx.ol;
    const mark = bullet ? "• " : ctx.ol++ + ". ";
    return mark + inner({ ol: 0 }) + "\n";
  }
  if (tag === "P" || tag === "DIV" || tag === "BLOCKQUOTE" || tag === "PRE") {
    const t = inner();
    return (t === "\n" ? "" : t) + "\n";        // пустой абзац Quill (<p><br></p>) = одна пустая строка
  }
  return inner();
}

// Собирает анкету открытой версии: { html, text }
function buildCopy() {
  const v = versionOf(state.c, state.view);
  let out = "<b>" + esc(v.name || "") + "</b>\n";
  if (v.title) out += "<i>" + esc(v.title) + "</i>\n";
  if (v.quote) out += "«" + esc(v.quote) + "»\n";
  out += "\n";

  const doc = new DOMParser().parseFromString(cleanHtml(v.anketa || ""), "text/html");
  out += [...doc.body.childNodes].map((n) => simplify(n)).join("");

  const arts = artsOf(v);
  if (arts.length) out += "\n<b>Арты:</b>\n" + arts.map(esc).join("\n") + "\n";

  out = out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const text = new DOMParser().parseFromString(out, "text/html").body.textContent;
  const html = out.replace(/\n/g, "<br>");
  return { html, text };
}

const artsOf = (v) => (v.arts || "").split(/\s+/).filter((u) => /^https:\/\//i.test(u));

async function copyAnketa() {
  const { html, text } = buildCopy();
  try {
    await navigator.clipboard.write([new ClipboardItem({
      "text/html": new Blob([html], { type: "text/html" }),
      "text/plain": new Blob([text], { type: "text/plain" })
    })]);
  } catch (e) {
    await navigator.clipboard.writeText(text);   // браузер не умеет HTML в буфер — хотя бы текст
  }
}

// Cloudinary отдаёт файл на скачивание, если в ссылке есть fl_attachment
const downloadUrl = (u) =>
  u.includes("res.cloudinary.com/") && u.includes("/upload/") ? u.replace("/upload/", "/upload/fl_attachment/") : u;

async function downloadArts() {
  const arts = artsOf(versionOf(state.c, state.view));
  for (const u of arts) {
    const a = document.createElement("a");
    const d = downloadUrl(u);
    a.href = d;
    if (d === u) { a.target = "_blank"; a.rel = "noopener"; }   // не Cloudinary — просто откроется во вкладке
    document.body.append(a);
    a.click();
    a.remove();
    await sleep(500);          // пауза, чтобы браузер не посчитал это спамом загрузок
  }
  return arts.length;
}

// Показывает кнопки (только админам). before — элемент, перед которым их поставить.
export function mountTgCopy(before) {
  const copyBtn = el("button", "ghost", "📋 Копировать анкету");
  copyBtn.type = "button";
  copyBtn.title = "Вся анкета открытой версии — для дубля в Telegram";
  copyBtn.onclick = async () => {
    try {
      await copyAnketa();
      copyBtn.textContent = "Скопировано ✓";
    } catch (e) {
      copyBtn.textContent = "Не вышло скопировать";
      console.warn(e);
    }
    setTimeout(() => { copyBtn.textContent = "📋 Копировать анкету"; }, 2000);
  };

  const dlBtn = el("button", "ghost", "⬇ Скачать арты");
  dlBtn.type = "button";
  dlBtn.title = "Если браузер спросит про несколько загрузок — разреши";
  dlBtn.onclick = async () => {
    dlBtn.disabled = true;
    const n = await downloadArts();
    dlBtn.textContent = n ? "Скачано: " + n : "Артов нет";
    setTimeout(() => { dlBtn.textContent = "⬇ Скачать арты"; dlBtn.disabled = false; }, 2000);
  };

  before.before(copyBtn, dlBtn);
}
