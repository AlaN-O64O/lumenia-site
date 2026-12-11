// Cloudflare Worker «lumenia-tg»: уведомления сайта в Telegram (заявки, новости, поддержка).
// Это КОПИЯ кода из Cloudflare, чтобы он был под рукой. Сайт его не выкладывает:
// после правки здесь вставь код в Cloudflare → Workers → lumenia-tg вручную.
// Секреты (TG_TOKEN, чаты) лежат в настройках воркера в Cloudflare, не здесь.
// Вызывает его tgPush / sendSupport из public/js/core/firebase.js.

const PROJECT = "lumenia-gods";
const SITE = "https://lumenia-gods.web.app";
const ALLOWED = [SITE, "https://lumenia-gods.firebaseapp.com"];

export default {
  async fetch(req, env) {
    const origin = req.headers.get("origin") || "";
    const cors = {
      "access-control-allow-origin": ALLOWED.includes(origin) ? origin : ALLOWED[0],
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type",
      "vary": "origin"
    };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST" || !ALLOWED.includes(origin)) return new Response("no", { status: 403, headers: cors });
    let out;
    try {
      const { kind, id, token, text } = JSON.parse(await req.text());
      out = await handle(env, kind, id, token, text);
    } catch (e) { out = "error: " + e.message; }
    return new Response(out, { headers: cors });
  }
};

// ---------- Firestore (читаем от имени пользователя, правила базы работают) ----------
async function getDoc(path, token) {
  const r = await fetch(
    "https://firestore.googleapis.com/v1/projects/" + PROJECT + "/databases/(default)/documents/" + path,
    { headers: { authorization: "Bearer " + token } }
  );
  if (!r.ok) return null;
  const j = await r.json();
  const o = {};
  for (const [k, v] of Object.entries(j.fields || {})) o[k] = v.stringValue ?? v.booleanValue ?? v.timestampValue ?? null;
  return o;
}

async function tg(env, method, payload) {
  const r = await fetch("https://api.telegram.org/bot" + env.TG_TOKEN + "/" + method, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload)
  });
  const d = await r.json().catch(() => ({}));
  if (!d.ok) throw new Error(method + ": " + (d.description || r.status));
}

const dest = (chat, thread) => {
  const t = { chat_id: String(chat || "").trim() };
  if (String(thread || "").trim()) t.message_thread_id = Number(thread);
  return t;
};

async function handle(env, kind, id, token, text) {
  if (kind === "support") return support(env, token, text);
  // у заявки гостя постоянный номер guest_<uid> — поэтому разрешено подчёркивание
  if (!token || !/^[A-Za-z0-9_]{10,48}$/.test(id || "")) return "bad request";
  const uid = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).user_id;
  const d = await getDoc((kind === "news" ? "news/" : "requests/") + id, token);
  if (!d) return "no access";
  if (d.authorUid !== uid || Date.now() - Date.parse(d.createdAt) > 5 * 60 * 1000) return "skip";

  if (kind === "news") {
    if (d.tg !== true) return "skip";
    const head = "📣 <b>" + esc(d.title || "Новость") + "</b>";
    const long = plainLength(toTelegramHtml(d.html)) > 3300;
    const foot = long ? '\n\n<a href="' + SITE + '/inbox.html">Читать полностью (во входящих на сайте)</a>' : "";
    const to = dest(env.FLOOD_CHAT, env.FLOOD_THREAD);
    const cover = d.image || firstImage(d.html);
    const body = fitText(d.html, 3300);
    if (cover) {
      const full = head + "\n\n" + body + foot;
      if (plainLength(full) <= 1000) {
        await tg(env, "sendPhoto", { ...to, photo: cover, caption: full, parse_mode: "HTML" });
        return "ok";
      }
      await tg(env, "sendPhoto", { ...to, photo: cover, caption: head, parse_mode: "HTML" });
    }
    await tg(env, "sendMessage", {
      ...to, parse_mode: "HTML", text: (cover ? "" : head + "\n\n") + body + foot,
      link_preview_options: { is_disabled: true }
    });
    return "ok";
  }

  if (kind === "request") {
    if (d.status !== "pending") return "skip";
    const link = SITE + "/admin.html?tab=requests&req=" + id;
    const isNew = d.type === "newchar";
    const ver = !isNew && d.version && d.version !== "normal"
      ? " (версия: " + esc(String(d.version)) + ")" : "";
    let text = (isNew ? "🆕 <b>Заявка на нового персонажа</b>" : "newFields" in d ? "📝 <b>Заявка на правку персонажа</b>" : "📝 <b>Заявка на правку анкеты</b>") +
      "\nПерсонаж: <b>" + esc(d.charName || "?") + "</b>" + ver + "\nОт: " + esc(d.authorNick || "?") +
      (String(id).startsWith("guest_") ? " (гостевой аккаунт)" : "");
    if (d.comment) text += "\nКомментарий: " + esc(String(d.comment).slice(0, 500));
    text += '\n\n<a href="' + escAttr(link) + '">Открыть в админ-панели</a>';
    await tg(env, "sendMessage", {
      ...dest(env.ADMIN_CHAT, env.ADMIN_THREAD), parse_mode: "HTML", text,
      link_preview_options: { is_disabled: true }
    });
    return "ok";
  }
  return "bad kind";
}

async function support(env, token, text) {
  text = String(text || "").trim();
  if (!token || text.length < 3 || text.length > 1500) return "bad request";
  const uid = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).user_id;
  const u = await getDoc("users/" + uid, token);   // заодно проверяет, что токен настоящий
  if (!u) return "no access";
  await tg(env, "sendMessage", {
    chat_id: String(env.SUPPORT_CHAT).trim(),
    parse_mode: "HTML",
    text: "🛠 <b>Поддержка сайта</b>\nОт: <b>" + esc(u.nick || "?") + "</b>" +
      (u.telegram ? " (@" + esc(u.telegram) + ")" : "") + "\n\n" + esc(text),
    link_preview_options: { is_disabled: true }
  });
  return "ok";
}

// ---------- Разметка (та же, что в functions/index.js) ----------
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s) => esc(s).replace(/"/g, "&quot;");
const unent = (s) => s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

function toTelegramHtml(html) {
  const out = [];
  const parts = (html || "").match(/<[^>]+>|[^<]+/g) || [];
  const SIMPLE = { strong: "b", b: "b", em: "i", i: "i", u: "u", s: "s", strike: "s", blockquote: "blockquote" };
  for (const part of parts) {
    if (part[0] !== "<") { out.push(esc(unent(part))); continue; }
    const m = part.match(/^<(\/?)([a-z0-9]+)([^>]*)>/i);
    if (!m) continue;
    const close = m[1] === "/", tag = m[2].toLowerCase(), attrs = m[3] || "";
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
    if (tag === "li") { out.push(close ? "\n" : "• "); continue; }
  }
  let s = out.join("");
  s = s.replace(/<(b|i|u|s|a|blockquote)>\s*<\/\1>/g, "");
  return s.replace(/\n{3,}/g, "\n\n").trim();
}
const plainLength = (s) => s.replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, " ").length;
function firstImage(html) {
  const m = (html || "").match(/<img[^>]+src="(https:\/\/[^"]+)"/i);
  return m ? unent(m[1]) : "";
}
function fitText(html, max) {
  const t = toTelegramHtml(html);
  if (plainLength(t) <= max && t.length <= max + 600) return t;
  return esc(unent(t.replace(/<[^>]+>/g, "")).slice(0, max).trimEnd()) + "…";
}