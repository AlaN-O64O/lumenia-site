// Cloudflare Worker «lumenia-tg»: уведомления сайта в Telegram (заявки, новости, поддержка)
// и удаление аккаунтов (кнопка админа + раз в сутки — старые гости без анкеты).
// Это КОПИЯ кода из Cloudflare, чтобы он был под рукой. Сайт его не выкладывает:
// после правки здесь вставь код в Cloudflare → Workers → lumenia-tg вручную.
// Секреты лежат в настройках воркера в Cloudflare, не здесь:
//   TG_TOKEN, ADMIN_CHAT/ADMIN_THREAD, FLOOD_CHAT/FLOOD_THREAD, SUPPORT_CHAT — Telegram;
//   FIREBASE_SA — сервисный ключ Firebase (JSON целиком), нужен только для удаления аккаунтов.
// Расписание (Cron Trigger) задаётся в Cloudflare: Settings → Triggers → Cron, например «0 3 * * *».
// Вызывают его tgPush / sendSupport / adminAction из public/js/core/firebase.js.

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
  },
  // Раз в сутки (Cron Trigger): удалить гостей, которые 5 дней ничего не подают
  async scheduled(event, env, ctx) {
    ctx.waitUntil(cleanupGuests(env).catch((e) => console.warn("Очистка гостей:", e)));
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

const tokenUid = (token) => JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).user_id;

async function handle(env, kind, id, token, text) {
  if (kind === "support") return support(env, token, text);
  if (kind === "deleteUser" || kind === "cleanupGuests") return adminAction(env, kind, id, token);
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

// ---------- Удаление аккаунтов (админ-доступ по сервисному ключу FIREBASE_SA) ----------
// Сервисный ключ обходит правила базы, поэтому каждое действие сначала проверяет, что просит админ.
const FS = "https://firestore.googleapis.com/v1/projects/" + PROJECT + "/databases/(default)/documents";
const DOC_NAME = "projects/" + PROJECT + "/databases/(default)/documents/";
const GUEST_DAYS = 5;

// Кнопки админ-панели: удалить аккаунт / почистить гостей сейчас
async function adminAction(env, kind, id, token) {
  if (!token) return "bad request";
  const uid = tokenUid(token);
  const me = await getDoc("users/" + uid, token);          // заодно проверяет, что токен настоящий
  if (!me || (me.role !== "admin" && me.role !== "admin_premium")) return "no access";
  if (!env.FIREBASE_SA) return "не настроен ключ FIREBASE_SA";

  if (kind === "cleanupGuests") {
    const removed = await cleanupGuests(env);
    return "ok:" + removed.length;
  }
  if (!/^[A-Za-z0-9]{10,40}$/.test(id || "")) return "bad request";
  if (id === uid) return "себя удалить нельзя";
  const res = await deleteAccount(env, id);
  try {
    await tg(env, "sendMessage", {
      ...dest(env.ADMIN_CHAT, env.ADMIN_THREAD), parse_mode: "HTML",
      text: "🗑 Аккаунт <b>" + esc(res.nick) + "</b> удалён. Удалил(а): " + esc(me.nick || "?") +
        (res.archived ? "\nВ архив ушли персонажи: " + res.archived : "")
    });
  } catch (e) { /* сообщение не обязательно */ }
  return "ok";
}

// Гости старше 5 дней: без анкеты или с отклонённой, после отказа прошло 5 дней
async function cleanupGuests(env) {
  const now = Date.now(), limit = GUEST_DAYS * 864e5;
  const removed = [];
  for (const u of await adminQuery(env, "users", eqStr("role", "guest"))) {
    const uid = u.name.split("/").pop();
    if (now - (Date.parse(fval(u, "createdAt") || "") || 0) < limit) continue;
    const r = await adminGet(env, "requests/guest_" + uid);
    if (r) {
      if (fval(r, "status") !== "rejected") continue;                   // на проверке или принята — не трогаем
      if (now - (Date.parse(fval(r, "resolvedAt") || "") || 0) < limit) continue;
    }
    try {
      await deleteAccount(env, uid);
      removed.push(fval(u, "nick") || uid);
    } catch (e) { console.warn("Гость " + uid + ":", e.message); }
  }
  if (removed.length) {
    try {
      await tg(env, "sendMessage", {
        ...dest(env.ADMIN_CHAT, env.ADMIN_THREAD), parse_mode: "HTML",
        text: "🧹 Удалены гостевые аккаунты (" + GUEST_DAYS + " дней без анкеты): " + removed.map((n) => esc(String(n))).join(", ")
      });
    } catch (e) { /* не обязательно */ }
  }
  return removed;
}

// Удаляет аккаунт целиком. Админов не трогает. Персонажи: аккаунт убирается из владельцев,
// а где он был единственным владельцем — персонаж уходит в архив.
async function deleteAccount(env, uid) {
  const u = await adminGet(env, "users/" + uid);
  const role = u ? (fval(u, "role") || "player") : "";
  if (u && role !== "guest" && role !== "player") throw new Error("админов удалять нельзя");

  // 1. Аккаунт входа. Если его уже нет — не страшно (можно повторить удаление после сбоя)
  const r = await fetch("https://identitytoolkit.googleapis.com/v1/projects/" + PROJECT + "/accounts:delete", {
    method: "POST",
    headers: { authorization: "Bearer " + await adminToken(env), "content-type": "application/json" },
    body: JSON.stringify({ localId: uid })
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    const m = (j.error && j.error.message) || String(r.status);
    if (!m.startsWith("USER_NOT_FOUND")) throw new Error("аккаунт входа: " + m);
  }

  // 2. Персонажи
  const writes = [];
  let archived = 0;
  const own = { fieldFilter: { field: { fieldPath: "ownerUids" }, op: "ARRAY_CONTAINS", value: { stringValue: uid } } };
  for (const c of await adminQuery(env, "characters", own)) {
    const owners = (((c.fields.ownerUids || {}).arrayValue || {}).values || [])
      .map((v) => v.stringValue).filter((x) => x && x !== uid);
    const fields = { ownerUids: { arrayValue: { values: owners.map((x) => ({ stringValue: x })) } } };
    const mask = ["ownerUids"];
    if (!owners.length) { fields.archived = { booleanValue: true }; mask.push("archived"); archived++; }
    writes.push({ update: { name: c.name, fields }, updateMask: { fieldPaths: mask } });
  }

  // 3. Личные данные: входящие, уведомления и метки Цвитора, карточки, логин, заявка гостя.
  //    Посты и комментарии в Цвиторе принадлежат персонажам — остаются.
  for (const d of await adminQuery(env, "inbox", null, "users/" + uid)) writes.push({ delete: d.name });
  for (const d of await adminQuery(env, "items", null, "soc_notifs/" + uid)) writes.push({ delete: d.name });
  for (const col of ["soc_reads", "soc_aliases"]) {
    for (const d of await adminQuery(env, col, eqStr("ownerUid", uid))) writes.push({ delete: d.name });
  }
  for (const p of ["users/", "logins/", "profiles/", "soc_presence/", "soc_notifs/"]) writes.push({ delete: DOC_NAME + p + uid });
  writes.push({ delete: DOC_NAME + "requests/guest_" + uid });
  for (let i = 0; i < writes.length; i += 400) {
    await adminApi(env, FS + ":commit", { method: "POST", body: JSON.stringify({ writes: writes.slice(i, i + 400) }) });
  }
  return { nick: (u && fval(u, "nick")) || uid, archived };
}

// Токен доступа Google по сервисному ключу (подписываем JWT ключом из FIREBASE_SA). Живёт час.
let saCache = null;
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
async function adminToken(env) {
  if (saCache && saCache.exp > Date.now() + 60000) return saCache.token;
  const sa = JSON.parse(env.FIREBASE_SA);
  const now = Math.floor(Date.now() / 1000);
  const enc = new TextEncoder();
  const part = (o) => b64url(enc.encode(JSON.stringify(o)));
  const unsigned = part({ alg: "RS256", typ: "JWT" }) + "." + part({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/cloud-platform",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600
  });
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (ch) => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(unsigned)));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=" + encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer") + "&assertion=" + unsigned + "." + b64url(sig)
  });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) throw new Error("сервисный ключ: " + (j.error_description || j.error || r.status));
  saCache = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return saCache.token;
}

async function adminApi(env, url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { authorization: "Bearer " + await adminToken(env), "content-type": "application/json" } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.error && j.error.message) || "HTTP " + r.status);
  return j;
}
async function adminGet(env, path) {
  const r = await fetch(FS + "/" + path, { headers: { authorization: "Bearer " + await adminToken(env) } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("чтение " + path + ": " + r.status);
  return r.json();
}
// Запрос к коллекции (parent — для вложенных: "users/<uid>")
async function adminQuery(env, collectionId, where, parent = "") {
  const q = { from: [{ collectionId }] };
  if (where) q.where = where;
  const res = await adminApi(env, FS + (parent ? "/" + parent : "") + ":runQuery",
    { method: "POST", body: JSON.stringify({ structuredQuery: q }) });
  return res.filter((x) => x.document).map((x) => x.document);
}
const eqStr = (field, value) => ({ fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: { stringValue: value } } });
const fval = (d, k) => {
  const v = d && d.fields && d.fields[k];
  return v ? (v.stringValue ?? v.booleanValue ?? v.timestampValue ?? null) : null;
};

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