// Телеграм-бот Lumenia: сервер читает базу и пишет в чаты. Токен бота лежит в секретах Firebase,
// на сайте (в браузере) его нет, поэтому украсть его нельзя.
//
//   news/{id}      новая новость (и галочка tg)  ->  чат «флуд»
//   requests/{id}  новая заявка на правку анкеты ->  чат админов
//   requests/{id}  заявку приняли/вернули        ->  чат админов
//
// ВАЖНО: регион ниже должен совпадать с регионом базы Firestore
// (Firebase Console -> Firestore Database -> вкладка «Настройки» / Location).
// nam5, us-central -> "us-central1"; eur3 -> "europe-west1"; europe-west -> "europe-west1" и т.д.
const { setGlobalOptions } = require("firebase-functions/v2");
const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const { defineSecret, defineString } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");

setGlobalOptions({ region: "us-central1", maxInstances: 3 });

const BOT_TOKEN = defineSecret("TELEGRAM_BOT_TOKEN");
const FLOOD_CHAT = defineString("TG_FLOOD_CHAT_ID");
const FLOOD_THREAD = defineString("TG_FLOOD_THREAD_ID", { default: "" });
const ADMIN_CHAT = defineString("TG_ADMIN_CHAT_ID");
const ADMIN_THREAD = defineString("TG_ADMIN_THREAD_ID", { default: "" });
const SITE_URL = defineString("SITE_URL", { default: "https://lumenia-gods.web.app" });

// ---------- Telegram ----------
async function tg(method, payload) {
  const res = await fetch("https://api.telegram.org/bot" + BOT_TOKEN.value() + "/" + method, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(method + ": " + (data.description || res.status));
  return data;
}

// Отправка не должна ронять функцию: пишем ошибку в лог и всё
async function safe(fn) {
  try { await fn(); } catch (e) { logger.error("Telegram не отправил:", e.message); }
}

function target(chat, thread) {
  const t = { chat_id: chat.value().trim() };
  const th = thread.value().trim();
  if (th) t.message_thread_id = Number(th);
  return t;
}

// ---------- Разметка ----------
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s) => esc(s).replace(/"/g, "&quot;");
const unent = (s) => s
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

// HTML из редактора сайта -> HTML, который понимает Telegram (b, i, u, s, a, blockquote)
function toTelegramHtml(html) {
  const out = [];
  const stack = [];
  let listDepth = 0;
  const parts = (html || "").match(/<[^>]+>|[^<]+/g) || [];
  for (const part of parts) {
    if (part[0] !== "<") { out.push(esc(unent(part))); continue; }
    const m = part.match(/^<(\/?)([a-z0-9]+)([^>]*)>/i);
    if (!m) continue;
    const close = m[1] === "/";
    const tag = m[2].toLowerCase();
    const attrs = m[3] || "";
    const SIMPLE = { strong: "b", b: "b", em: "i", i: "i", u: "u", s: "s", strike: "s", blockquote: "blockquote" };
    if (SIMPLE[tag]) { out.push(close ? "</" + SIMPLE[tag] + ">" : "<" + SIMPLE[tag] + ">"); continue; }
    if (/^h[1-6]$/.test(tag)) { out.push(close ? "</b>\n\n" : "<b>"); continue; }
    if (tag === "a") {
      if (close) { out.push("</a>"); continue; }
      const href = (attrs.match(/href="([^"]*)"/i) || [])[1] || "";
      out.push(/^https?:\/\//i.test(unent(href)) ? '<a href="' + escAttr(unent(href)) + '">' : "<a>");
      continue;
    }
    if (tag === "br") { out.push("\n"); continue; }
    if (tag === "p") { if (close) out.push("\n"); continue; }
    if (tag === "ul" || tag === "ol") { listDepth += close ? -1 : 1; continue; }
    if (tag === "li") { out.push(close ? "\n" : "• "); continue; }
    // всё остальное (img, span, div…) просто пропускаем
  }
  let s = out.join("");
  // Telegram ругается на пустые и незакрытые теги: чистим пустые пары
  s = s.replace(/<(b|i|u|s|a|blockquote)>\s*<\/\1>/g, "");
  return s.replace(/\n{3,}/g, "\n\n").trim();
}
const plainLength = (s) => s.replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, " ").length;

function firstImage(html) {
  const m = (html || "").match(/<img[^>]+src="(https:\/\/[^"]+)"/i);
  return m ? unent(m[1]) : "";
}

// Режем длинный текст, не ломая теги: если не влезает — берём начало как простой текст
function fitText(html, max) {
  const t = toTelegramHtml(html);
  if (plainLength(t) <= max && t.length <= max + 600) return t;
  const plain = unent(t.replace(/<[^>]+>/g, ""));
  return esc(plain.slice(0, max).trimEnd()) + "…";
}

// ---------- Новости -> чат «флуд» ----------
exports.newsToTelegram = onDocumentCreated(
  { document: "news/{id}", secrets: [BOT_TOKEN] },
  async (event) => {
    const n = event.data && event.data.data();
    if (!n || n.tg === false || n.tg === undefined) return;   // галочка не стояла

    const link = SITE_URL.value() + "/news.html#" + event.params.id;
    const head = "📣 <b>" + esc(n.title || "Новость") + "</b>";
    const foot = '\n\n<a href="' + escAttr(link) + '">Читать на сайте</a>';
    const to = target(FLOOD_CHAT, FLOOD_THREAD);
    const cover = n.image || firstImage(n.html);

    await safe(async () => {
      const body = fitText(n.html, 3300);
      if (cover) {
        const full = head + "\n\n" + body + foot;
        if (plainLength(full) <= 1000) {
          await tg("sendPhoto", { ...to, photo: cover, caption: full, parse_mode: "HTML" });
          return;
        }
        await tg("sendPhoto", { ...to, photo: cover, caption: head, parse_mode: "HTML" });
      }
      await tg("sendMessage", {
        ...to, parse_mode: "HTML", text: (cover ? "" : head + "\n\n") + body + foot,
        link_preview_options: { is_disabled: true }
      });
    });
  }
);

// ---------- Заявки на правку анкеты -> чат админов ----------
exports.requestToTelegram = onDocumentCreated(
  { document: "requests/{id}", secrets: [BOT_TOKEN] },
  async (event) => {
    const r = event.data && event.data.data();
    if (!r) return;
    const link = SITE_URL.value() + "/admin.html?tab=requests&req=" + event.params.id;
        let text = (r.type === "newchar" ? "🆕 <b>Заявка на нового персонажа</b>\n" : "📝 <b>Заявка на правку анкеты</b>\n") +
      "Персонаж: <b>" + esc(r.charName || "?") + "</b>" + (r.version === "infected" ? " (заражённая версия)" : r.version === "fusion" ? " (Слияние)" : "") + "\n" +
      "От: " + esc(r.authorNick || "?");
    if (r.comment) text += "\nКомментарий: " + esc(String(r.comment).slice(0, 500));
    text += '\n\n<a href="' + escAttr(link) + '">Открыть в админ-панели</a>';
    await safe(() => tg("sendMessage", {
      ...target(ADMIN_CHAT, ADMIN_THREAD), parse_mode: "HTML", text,
      link_preview_options: { is_disabled: true }
    }));
  }
);

// ---------- Заявку проверили -> чат админов (чтобы все видели, что она закрыта) ----------
exports.requestResolvedToTelegram = onDocumentUpdated(
  { document: "requests/{id}", secrets: [BOT_TOKEN] },
  async (event) => {
    const before = event.data.before.data();
    const after = event.data.after.data();
    if (!before || !after || before.status !== "pending") return;
    if (after.status !== "approved" && after.status !== "rejected") return;
    const ok = after.status === "approved";
    let text = (ok ? "✅ Заявка принята" : "↩️ Заявка возвращена") + "\n" +
      "Персонаж: <b>" + esc(after.charName || "?") + "</b>" + (after.version === "infected" ? " (заражённая версия)" : after.version === "fusion" ? " (Слияние)" : "") + "\n" +
      "Автор: " + esc(after.authorNick || "?") + " · проверил(а): " + esc(after.resolvedBy || "?");
    if (!ok && after.adminComment) text += "\nКомментарий: " + esc(String(after.adminComment).slice(0, 500));
    await safe(() => tg("sendMessage", { ...target(ADMIN_CHAT, ADMIN_THREAD), parse_mode: "HTML", text }));
  }
);
