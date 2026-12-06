import { collection, doc, getDocs, query, where, serverTimestamp } from "./sdk/firestore.js";
import { el, fmt } from "../lib/dom.js";
import { richView } from "../lib/rich-view.js";

const STATUS = { pending: "ждёт проверки", approved: "принята", rejected: "не принята" };
const REL_STATUS = { pending: "ждёт ответа", approved: "принято", rejected: "не принято" };

// uid всех админов
export async function adminUids(db) {
  const s = await getDocs(query(collection(db, "users"), where("role", "in", ["admin", "admin_premium"])));
  return s.docs.map((d) => d.id);
}

// Положить сообщение в папку пользователя uid (внутри batch)
export function pushNotice(batch, db, uid, type, req, me) {
  const data = {
    type,
    reqId: req.id,
    charId: req.charId,
    charName: req.charName,
    authorNick: req.authorNick,
    actorUid: me.user.uid,
    actorNick: me.nick,
    createdAt: serverTimestamp(),
    read: false
  };
  if (req.toId) {
    data.toId = req.toId;
    data.toName = req.toName || "";
  }
  if (req.kind) data.title = req.kind;
  batch.set(doc(collection(db, "users", uid, "inbox")), data);
}

// Короткий текст сообщения: значок, заголовок, подпись
export function noticeText(n) {
  const ch = "«" + (n.charName || "?") + "»";
  const pair = ch + " → «" + (n.toName || "?") + "»";
  const nc = n.title === "newchar";   // заявка на нового персонажа
  switch (n.type) {
    case "request_sent":
      return { icon: "📨", title: (nc ? "Подана заявка на нового персонажа " : "Подана заявка на правку персонажа ") + ch, sub: "Подал(а): " + n.authorNick };
    case "request_new":
      return { icon: "📝", title: (nc ? "Новая заявка на нового персонажа " : "Новая заявка на правку персонажа ") + ch, sub: "Подал(а): " + n.authorNick };
    case "request_approved":
      return { icon: "✅", title: "Заявка принята: " + ch, sub: "Проверил(а): " + n.actorNick };
    case "request_rejected":
      return { icon: "↩️", title: "Заявка не принята: " + ch, sub: "Проверил(а): " + n.actorNick + ". Открой, чтобы прочитать комментарий" };
    case "admin_approved":
      return { icon: "✅", title: n.actorNick + " принял(а) заявку: " + ch, sub: "Подал(а): " + n.authorNick };
    case "admin_rejected":
      return { icon: "↩️", title: n.actorNick + " вернул(а) заявку: " + ch, sub: "Подал(а): " + n.authorNick };
    case "relation_sent":
      return { icon: "💬", title: "Подана заявка на отношения: " + pair, sub: "Подал(а): " + n.authorNick };
    case "relation_new":
      return { icon: "🤝", title: "Новая заявка на отношения: " + pair, sub: "Подал(а): " + n.authorNick + ". Нужен твой ответ" };
    case "relation_approved":
      return { icon: "✅", title: "Отношения приняты: " + pair, sub: "Ответил(а): " + n.actorNick };
    case "relation_rejected":
      return { icon: "↩️", title: "Отношения не приняты: " + pair, sub: "Ответил(а): " + n.actorNick + ". Открой, чтобы прочитать комментарий" };
    case "news":
      return { icon: "📣", title: n.title || "Новость", sub: "Новость от " + (n.actorNick || n.authorNick || "админа") };
    default:
      return { icon: "🔔", title: "Уведомление", sub: "" };
  }
}

function column(title, html, emptyText) {
  const c = el("div", "compare-col");
  c.append(el("h3", "", title));
  const { wrap, body } = richView(html);
  if (!body.innerHTML) body.innerHTML = '<p class="muted">' + emptyText + "</p>";
  c.append(wrap);
  return c;
}

// Заявка на нового персонажа: все поля и анкета
function newcharView(r) {
  const root = el("div");
  const d = r.data || {};
  const meta = el("div", "m-meta");
  const badge = el("span", "badge" + (r.status === "rejected" ? " red" : ""), STATUS[r.status] || r.status);
  meta.append("Новый персонаж · подал(а) " + (r.authorNick || "?") + " · " + fmt(r.createdAt) + " ", badge);
  if (r.createdCharId) {
    const link = el("a", "", "открыть персонажа");
    link.href = "god.html?id=" + r.createdCharId;
    link.style.color = "var(--accent)";
    meta.append(" · ", link);
  }
  root.append(meta);

  const row = (label, val) => { if (val) root.append(el("div", "m-label", label), el("div", "m-text", val)); };
  row("Имя", d.name); row("Титул", d.title); row("Цитата", d.quote);
  row("Аватарка", d.avatar); row("Арты", d.arts);

  root.append(el("div", "m-label", "Анкета"));
  const { wrap, body } = richView(d.anketa);
  if (!body.innerHTML) body.innerHTML = '<p class="muted">Пусто.</p>';
  root.append(wrap);

  if (r.comment) root.append(el("div", "m-label", "Комментарий автора"), el("div", "m-text", r.comment));
  if (r.status === "approved" || r.status === "rejected") {
    root.append(el("div", "m-label",
      (r.status === "approved" ? "Заявка принята" : "Заявка не принята") +
      (r.resolvedBy ? " · " + r.resolvedBy : "") + (r.resolvedAt ? " · " + fmt(r.resolvedAt) : "")));
    if (r.adminComment) root.append(el("div", "m-text", r.adminComment));
  }
  return root;
}

// Полное описание заявки на правку анкеты: прежняя и новая анкеты, комментарии
export function requestView(r) {
  if (r.type === "newchar") return newcharView(r);
  const root = el("div");

  const meta = el("div", "m-meta");
  const link = el("a", "", r.charName || "персонаж");
  link.href = "god.html?id=" + r.charId;
  link.style.color = "var(--accent)";
  const badge = el("span", "badge" + (r.status === "rejected" ? " red" : ""), STATUS[r.status] || r.status);
  meta.append("Персонаж: ", link, " · подал(а) " + (r.authorNick || "?") + " · " + fmt(r.createdAt) + " ", badge);
  root.append(meta);

  const cmp = el("div", "compare");
  cmp.append(
    column("Прежняя анкета", r.baseHtml, "Анкета была пустой."),
    column("Изменённая анкета", r.newHtml, "Пусто.")
  );
  root.append(cmp);

  if (r.comment) {
    root.append(el("div", "m-label", "Комментарий автора"), el("div", "m-text", r.comment));
  }
  if (r.status === "approved" || r.status === "rejected") {
    root.append(el("div", "m-label",
      (r.status === "approved" ? "Заявка принята" : "Заявка не принята") +
      (r.resolvedBy ? " · " + r.resolvedBy : "") +
      (r.resolvedAt ? " · " + fmt(r.resolvedAt) : "")));
    if (r.adminComment) root.append(el("div", "m-text", r.adminComment));
  }
  return root;
}

// Полное описание отношений: кто к кому, подпись, описание, ответ владельца
export function relationView(r, ctx) {
  const root = el("div");

  const meta = el("div", "m-meta");
  const from = el("a", "", ctx.charName || "персонаж");
  from.href = "god.html?id=" + ctx.charId;
  from.style.color = "var(--accent)";
  const to = el("a", "", r.toName || "персонаж");
  to.href = "god.html?id=" + r.toId;
  to.style.color = "var(--accent)";
  const badge = el("span", "badge" + (r.status === "rejected" ? " red" : ""), REL_STATUS[r.status] || r.status);
  meta.append("Отношения: ", from, " → ", to,
    " · подал(а) " + (r.author || "?") + " · " + fmt(r.createdAt) + " ", badge);
  root.append(meta);

  if (r.title) {
    root.append(el("div", "m-label", "Подпись"), el("div", "m-text", r.title));
  }
  root.append(el("div", "m-label", "Описание"));
  const { wrap, body } = richView(r.html);
  if (!body.innerHTML) body.innerHTML = '<p class="muted">Без описания.</p>';
  root.append(wrap);

  if ((r.status === "approved" || r.status === "rejected") && r.reviewedBy) {
    root.append(el("div", "m-label",
      (r.status === "approved" ? "Принято" : "Не принято") + " · " + r.reviewedBy +
      (r.reviewedAt ? " · " + fmt(r.reviewedAt) : "")));
    if (r.reviewComment) root.append(el("div", "m-text", r.reviewComment));
  }
  return root;
}