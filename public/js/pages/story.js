// Страница story.html: разделы → ветки → хронология глав.
// Данные: коллекция story (разделы, ветки, главы без текста) и storyText (тексты глав, грузятся по клику).
// Скрытые куски глав — storySecret (см. раздел «Скрытый текст» ниже).
import { userReady } from "../core/header.js";
import { db } from "../core/firebase.js";
import { collection, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch, serverTimestamp, query, where } from "../core/sdk/firestore.js";
import { pickFiles, uploadImage } from "../lib/cloudinary.js";
import { $, el, fmt } from "../lib/dom.js";
import { richView } from "../lib/rich-view.js";
import { cleanHtml } from "../lib/sanitize.js";
import { createAnketaEditor, setEditorHtml, readEditor } from "../lib/editor.js";
import { loadFonts } from "../lib/fonts.js";
import { startDraft } from "../lib/draft.js";

loadFonts();

const me = await userReady;
const isAdmin = !!(me && me.isAdmin);
const wide = window.matchMedia("(min-width: 800px)");
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const hasVT = !!document.startViewTransition && !reduced;
if (!hasVT) $("stage").classList.add("nvt");
wide.onchange = () => render();

const show = (id) => $(id).classList.remove("hidden");
const hide = (id) => $(id).classList.add("hidden");
const change = (fn) => (hasVT ? document.startViewTransition(fn) : fn());   // плавный переход между экранами

const T = {   // [новый, правка, вопрос при удалении]
  section: ["Новый раздел", "Править раздел", "Удалить раздел? Все его ветки и главы пропадут."],
  branch: ["Новая ветка", "Править ветку", "Удалить ветку? Все её главы пропадут."],
  chapter: ["Новая глава", "Править главу", "Удалить главу?"]
};

// ───── Данные ─────
let items = [];
const sel = { sec: "", br: "" };   // что сейчас раскрыто
const byOrder = (a, b) => (a.order || 0) - (b.order || 0);
const get = (id) => items.find((i) => i.id === id);
const kids = (parentId, type) => items.filter((i) => i.type === type && i.parentId === parentId).sort(byOrder);
const sections = () => items.filter((i) => i.type === "section").sort(byOrder);
const ms = (i) => (i.createdAt && i.createdAt.toMillis ? i.createdAt.toMillis() : 0);
const isNew = (c) => Date.now() - ms(c) < 7 * 864e5;   // «НОВОЕ» — глава моложе недели
// картинки с Cloudinary просим уменьшенными (быстрее грузятся). Если картинки вдруг пропадут — верни: return u;
const small = (u, w) => (u && u.includes("/upload/") ? u.replace("/upload/", "/upload/w_" + w + ",c_limit,q_auto,f_auto/") : u);

async function load() {
  const snap = await getDocs(collection(db, "story"));
  items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// «Текущая глава»: у ветки — последняя в хронологии; у раздела — самая свежая из текущих глав его веток
const currentOf = (brId) => { const c = kids(brId, "chapter"); return c[c.length - 1] || null; };
function sectionCurrent(secId) {
  let best = null;
  for (const b of kids(secId, "branch")) {
    const c = currentOf(b.id);
    if (c && (!best || ms(c) > ms(best.ch))) best = { ch: c, br: b };
  }
  return best;
}
function currentLine(item) {
  let cur = null, where = "";
  if (item.type === "branch") cur = currentOf(item.id);
  else { const b = sectionCurrent(item.id); if (b) { cur = b.ch; where = b.br.name + " · "; } }
  if (!cur) return null;
  const line = el("div", "st-cur");
  line.append(el("span", "st-cur-lab", "Сейчас: "), document.createTextNode(where + cur.name));
  if (isNew(cur)) line.append(el("span", "st-new", "НОВОЕ"));
  return line;
}

// ───── Мелкие кусочки интерфейса ─────
function thumb(item, cls, w) {
  const d = el("div", cls);
  if (item.image) {
    const img = document.createElement("img");
    img.src = small(item.image, w); img.alt = ""; img.loading = "lazy"; img.decoding = "async";
    d.append(img);
  } else d.textContent = (item.name || "?")[0];
  return d;
}
function press(node, fn) {   // div как кнопка: клик и Enter
  node.setAttribute("role", "button"); node.tabIndex = 0;
  node.onclick = fn;
  node.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } };
}
function adminTools(item) {
  if (!isAdmin) return null;
  const box = el("div", "st-tools");
  const mk = (txt, title, fn) => {
    const b = el("button", "st-tool", txt);
    b.type = "button"; b.title = title;
    b.onclick = (e) => { e.stopPropagation(); fn(); };
    b.onkeydown = (e) => e.stopPropagation();
    return b;
  };
  const v = !wide.matches;
  box.append(
    mk(v ? "▲" : "◀", v ? "Выше" : "Левее", () => move(item, -1)),
    mk(v ? "▼" : "▶", v ? "Ниже" : "Правее", () => move(item, 1)),
    mk("✎", "Править", () => (item.type === "chapter" ? openChapterEditor(item.parentId, item) : openForm(item.type, item.parentId, item)))
  );
  return box;
}
function addTile(parent, type, parentId, label) {
  if (!isAdmin) return;
  const a = el("div", "st-add", label);
  press(a, () => (type === "chapter" ? openChapterEditor(parentId, null) : openForm(type, parentId, null)));
  parent.append(a);
}

// Нажали на раздел или ветку: раскрыть; нажали на уже раскрытый (телефон) — свернуть
function pick(item) {
  change(() => {
    if (item.type === "section") { sel.sec = sel.sec === item.id ? "" : item.id; sel.br = ""; }
    else sel.br = sel.br === item.id ? "" : item.id;
    render();
  });
}

// ───── ТЕЛЕФОН: лента вниз ─────
function banner(item, on) {
  const b = el("div", "st-banner" + (on ? " on" : ""));
  b.style.viewTransitionName = "v" + item.id;
  const t = el("div", "st-bt");
  t.append(el("div", "st-name", item.name));
  if (item.desc) t.append(el("div", "st-desc", item.desc));
  const cur = currentLine(item);
  if (cur) t.append(cur);
  b.append(thumb(item, "st-ico", 120), t, el("span", "st-chev", "›"));
  const tools = adminTools(item);
  if (tools) b.append(tools);
  press(b, () => pick(item));
  return b;
}
function chapterRow(c, i, n) {
  const r = el("div", "st-ch" + (i === 0 ? " is-first" : "") + (i === n - 1 ? " is-last cur" : ""));
  r.style.viewTransitionName = "v" + c.id;
  const t = el("div", "st-ch-t", c.name);
  if (isNew(c)) t.append(el("span", "st-new", "НОВОЕ"));
  r.append(t);
  if (c.createdAt) r.append(el("div", "st-ch-d", fmt(c.createdAt)));
  const tools = adminTools(c);
  if (tools) r.append(tools);
  press(r, () => openChapter(c));
  return r;
}
function timelineV(br) {
  const box = el("div", "st-line");
  const chs = kids(br.id, "chapter");
  chs.forEach((c, i) => box.append(chapterRow(c, i, chs.length)));
  if (!chs.length && !isAdmin) box.append(el("p", "muted", "Глав пока нет."));
  addTile(box, "chapter", br.id, "+ Добавить главу");
  return box;
}
function renderPhone(stage) {
  $("crumbs").classList.add("hidden");
  const list = el("div", "st-list");
  const secs = sel.sec ? [get(sel.sec)] : sections();
  for (const s of secs) {
    list.append(banner(s, sel.sec === s.id));
    if (sel.sec !== s.id) continue;
    const sub = el("div", "st-sub");
    const brs = sel.br ? [get(sel.br)] : kids(s.id, "branch");
    for (const b of brs) {
      sub.append(banner(b, sel.br === b.id));
      if (sel.br === b.id) sub.append(timelineV(b));
    }
    if (!sel.br) {
      if (!brs.length && !isAdmin) sub.append(el("p", "muted", "Здесь пока пусто."));
      addTile(sub, "branch", s.id, "+ Добавить ветку");
    }
    list.append(sub);
  }
  if (!sel.sec) {
    if (!secs.length && !isAdmin) list.append(el("p", "muted", "Сюжет скоро появится."));
    addTile(list, "section", "", "+ Добавить раздел");
  }
  stage.append(list);
}

// ───── КОМПЬЮТЕР: карточки вправо-влево ─────
function chip(label, fn, vtName, current) {
  const b = el("button", "crumb" + (current ? " cur" : ""), label);
  b.type = "button";
  if (vtName) b.style.viewTransitionName = vtName;
  if (fn && !current) b.onclick = () => change(() => { fn(); render(); });
  return b;
}
function card(it) {
  const c = el("div", "st-card");
  c.style.viewTransitionName = "v" + it.id;
  const info = el("div", "st-card-info");
  info.append(el("div", "st-name", it.name));
  if (it.desc) info.append(el("div", "st-desc st-clamp", it.desc));
  const cur = currentLine(it);
  if (cur) info.append(cur);
  c.append(thumb(it, "st-card-pic", 600), info);
  const tools = adminTools(it);
  if (tools) c.append(tools);
  press(c, () => pick(it));
  return c;
}
function chapterCard(c, i, n) {
  const k = el("div", "st-tc" + (i === 0 ? " is-first" : "") + (i === n - 1 ? " is-last cur" : ""));
  k.style.viewTransitionName = "v" + c.id;
  const box = el("div", "st-tc-box");
  box.append(el("div", "st-tc-n", "Глава " + (i + 1)));
  const t = el("div", "st-ch-t", c.name);
  if (isNew(c)) t.append(el("span", "st-new", "НОВОЕ"));
  box.append(t);
  if (c.createdAt) box.append(el("div", "st-ch-d", fmt(c.createdAt)));
  const tools = adminTools(c);
  if (tools) box.append(tools);
  k.append(box);
  press(k, () => openChapter(c));
  return k;
}
function renderWide(stage) {
  const crumbs = $("crumbs");
  crumbs.textContent = "";
  crumbs.classList.toggle("hidden", !sel.sec);
  const s = sel.sec ? get(sel.sec) : null;
  const b = sel.br ? get(sel.br) : null;
  if (s) {
    const sep = () => el("span", "crumb-sep", "›");
    crumbs.append(chip("‹ Разделы", () => { sel.sec = ""; sel.br = ""; }));
    crumbs.append(sep(), chip(s.name, () => { sel.br = ""; }, "v" + s.id, !b));
    if (b) crumbs.append(sep(), chip(b.name, null, "v" + b.id, true));
  }
  const head = b || s;
  if (head && head.desc) stage.append(el("p", "st-desc st-head-desc", head.desc));

  if (b) {
    const chs = kids(b.id, "chapter");
    const tl = el("div", "st-tl");
    chs.forEach((c, i) => tl.append(chapterCard(c, i, chs.length)));
    if (!chs.length && !isAdmin) tl.append(el("p", "muted", "Глав пока нет."));
    addTile(tl, "chapter", b.id, "+ Добавить главу");
    stage.append(tl);
    tl.scrollLeft = tl.scrollWidth;   // открываем на свежих главах
    return;
  }
  const list = s ? kids(s.id, "branch") : sections();
  const row = el("div", "st-row");
  for (const it of list) row.append(card(it));
  if (!list.length && !isAdmin) row.append(el("p", "muted", s ? "Здесь пока пусто." : "Сюжет скоро появится."));
  addTile(row, s ? "branch" : "section", s ? s.id : "", s ? "+ Добавить ветку" : "+ Добавить раздел");
  stage.append(row);
}

function render() {
  if (sel.sec && !get(sel.sec)) { sel.sec = ""; sel.br = ""; }
  if (sel.br && !get(sel.br)) sel.br = "";
  const stage = $("stage");
  stage.textContent = "";
  if (wide.matches) renderWide(stage); else renderPhone(stage);
}

// ───── Порядок и удаление ─────
async function move(item, dir) {
  const list = kids(item.parentId, item.type);
  const i = list.findIndex((x) => x.id === item.id), j = i + dir;
  if (j < 0 || j >= list.length) return;
  const a = list[i], b = list[j];
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "story", a.id), { order: b.order });
    batch.update(doc(db, "story", b.id), { order: a.order });
    await batch.commit();
    await load();
    change(render);
  } catch (e) { alert("Не удалось переставить: " + e.message); }
}
async function removeItem(item) {
  const ids = [item.id];
  if (item.type === "section") for (const b of kids(item.id, "branch")) ids.push(b.id, ...kids(b.id, "chapter").map((c) => c.id));
  if (item.type === "branch") ids.push(...kids(item.id, "chapter").map((c) => c.id));
  try {
    // сначала скрытые куски удаляемых глав
    const chIds = ids.filter((id) => get(id).type === "chapter");
    for (let i = 0; i < chIds.length; i += 30) {
      const s = await getDocs(query(collection(db, "storySecret"), where("chapterId", "in", chIds.slice(i, i + 30))));
      if (!s.size) continue;
      const batch = writeBatch(db);
      s.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    for (let i = 0; i < ids.length; i += 200) {
      const batch = writeBatch(db);
      for (const id of ids.slice(i, i + 200)) {
        batch.delete(doc(db, "story", id));
        if (get(id).type === "chapter") batch.delete(doc(db, "storyText", id));
      }
      await batch.commit();
    }
    if (ids.includes(sel.sec)) { sel.sec = ""; sel.br = ""; }
    if (ids.includes(sel.br)) sel.br = "";
    await load();
    change(render);
  } catch (e) { alert("Не удалось удалить: " + e.message); }
}

// ───── Окно раздела / ветки ─────
let fm = null;
const drawImg = () => {
  $("fmImg").classList.toggle("hidden", !fm.image);
  $("fmImgDel").classList.toggle("hidden", !fm.image);
  if (fm.image) $("fmImg").src = small(fm.image, 200);
};
function openForm(type, parentId, item) {
  fm = { id: item ? item.id : "", type, parentId, image: item ? item.image || "" : "" };
  $("fmTitle").textContent = T[type][item ? 1 : 0];
  $("fmName").value = item ? item.name : "";
  $("fmDesc").value = item ? item.desc || "" : "";
  $("fmErr").textContent = ""; $("fmStatus").textContent = "";
  $("fmDel").classList.toggle("hidden", !item);
  $("fmSave").disabled = false;
  drawImg();
  show("fmModal");
}
$("fmImgBtn").onclick = async () => {
  const [file] = await pickFiles(false);
  if (!file) return;
  $("fmStatus").textContent = "Загружаю картинку…";
  try { fm.image = await uploadImage(file, "art"); drawImg(); $("fmStatus").textContent = "Готово ✓"; }
  catch (e) { $("fmStatus").textContent = "Ошибка загрузки: " + e.message; }
};
$("fmImgDel").onclick = () => { fm.image = ""; drawImg(); };
$("fmSave").onclick = async () => {
  const name = $("fmName").value.trim();
  if (!name) { $("fmErr").textContent = "Нужно название."; return; }
  $("fmSave").disabled = true;
  try {
    const data = { type: fm.type, parentId: fm.parentId, name, desc: $("fmDesc").value.trim(), image: fm.image };
    if (fm.id) await updateDoc(doc(db, "story", fm.id), { ...data, updatedAt: serverTimestamp() });
    else await setDoc(doc(collection(db, "story")), { ...data, order: Date.now(), createdAt: serverTimestamp() });
    hide("fmModal");
    await load();
    change(render);
  } catch (e) {
    $("fmErr").textContent = "Не удалось сохранить: " + e.message;
    $("fmSave").disabled = false;
  }
};
$("fmDel").onclick = async () => {
  const it = get(fm.id);
  if (!it || !confirm(T[it.type][2])) return;
  hide("fmModal");
  await removeItem(it);
};

// ───── Чтение главы ─────
const textCache = new Map();
async function loadText(id) {
  if (textCache.has(id)) return textCache.get(id);
  let html = "";
  try {
    const s = await getDoc(doc(db, "storyText", id));
    if (s.exists()) html = s.data().html || "";
  } catch (e) { return ""; }
  textCache.set(id, html);
  return html;
}

// ───── Скрытый текст ─────
// Админ выделяет кусок главы и жмёт 🔒 — кусок помечается классом ql-sec-<id> (свой формат Quill).
// При сохранении содержимое таких кусков вырезается из storyText (его читают все!) и кладётся в
// storySecret/<id> = { chapterId, parts: [html кусков по порядку], uids: [кому можно], names: [их ники] }.
// Правила базы отдают storySecret только админам и тем, чей uid в списке. В тексте остаются пустые
// метки ql-sec-<id>: у кого есть доступ — туда возвращается текст, у остальных — плашка «🔒 скрыто».
const SEC = /(?:^|\s)ql-sec-([A-Za-z0-9]+)(?:\s|$)/;
const secOf = (n) => { const m = SEC.exec(n.getAttribute("class") || ""); return m ? m[1] : ""; };
// метки верхнего уровня (вложенную в другую метку не трогаем — её содержимое уже внутри внешней)
const secretNodes = (root) => [...root.querySelectorAll('[class*="ql-sec-"]')]
  .filter((n) => secOf(n) && !n.parentElement.closest('[class*="ql-sec-"]'));
const who = (s) => (s.names && s.names.length ? s.names.join(", ") : "только админы");
const newSecId = () => { const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; let r = ""; for (const b of crypto.getRandomValues(new Uint8Array(16))) r += a[b % 62]; return r; };
const canSecrets = isAdmin || !!(me && me.isMember);
const secCache = new Map();
// Скрытые куски главы, доступные мне: { id: { parts, uids, names } }. strict — ошибку не глотать (для редактора)
async function loadSecrets(chId, html, strict = false) {
  if (!html || !html.includes("ql-sec-") || !canSecrets) return {};
  if (secCache.has(chId)) return secCache.get(chId);
  const out = {};
  try {
    const cond = [where("chapterId", "==", chId)];
    if (!isAdmin) cond.push(where("uids", "array-contains", me.user.uid));
    const s = await getDocs(query(collection(db, "storySecret"), ...cond));
    s.forEach((d) => { out[d.id] = d.data(); });
  } catch (e) { if (strict) throw e; return {}; }
  secCache.set(chId, out);
  return out;
}
// Чтение: вернуть доступные куски на место, остальные закрыть плашкой
function showSecrets(body, secrets) {
  const seen = new Map();
  for (const n of secretNodes(body)) {
    const id = secOf(n), s = secrets[id], i = seen.get(id) || 0;
    seen.set(id, i + 1);
    if (s) {
      n.innerHTML = cleanHtml((s.parts || [])[i] || "");
      n.classList.add("st-secret");
      n.title = "Видят: " + who(s);
      if (i === 0) n.prepend(el("span", "st-secret-tag", "🔒 " + who(s)));
      continue;
    }
    const prev = n.previousSibling;
    if (prev && prev.nodeType === 1 && secOf(prev) === id) { n.remove(); continue; }   // кусок того же секрета вплотную — одной плашки хватит
    n.classList.add("st-secret-locked");
    n.textContent = "🔒 скрыто";
  }
}
// Редактор: вставить скрытые куски обратно в текст
function fillSecrets(html, secrets) {
  if (!html.includes("ql-sec-")) return html;
  const box = document.createElement("div");
  box.innerHTML = cleanHtml(html);
  const seen = new Map();
  for (const n of secretNodes(box)) {
    const id = secOf(n), i = seen.get(id) || 0;
    seen.set(id, i + 1);
    n.innerHTML = secrets[id] ? cleanHtml((secrets[id].parts || [])[i] || "") : "";
  }
  return box.innerHTML;
}
// Сохранение: вырезать скрытые куски из текста → { html: открытый текст, parts: { id: [html...] } }
function splitSecrets(html) {
  const parts = {};
  if (!html.includes("ql-sec-")) return { html, parts };
  const box = document.createElement("div");
  box.innerHTML = html;
  for (const n of secretNodes(box)) {
    (parts[secOf(n)] ||= []).push(cleanHtml(n.innerHTML));
    n.textContent = "";
  }
  return { html: box.innerHTML, parts };
}

let chList = [], chIdx = 0, chToken = 0;
async function showChapter() {
  const ch = chList[chIdx];
  const br = get(ch.parentId);
  $("chTitle").textContent = ch.name;
  $("chMeta").textContent = (br ? br.name + " · " : "") + "Глава " + (chIdx + 1) + " из " + chList.length + (ch.createdAt ? " · " + fmt(ch.createdAt) : "");
  $("chPrev").disabled = chIdx === 0;
  $("chNext").disabled = chIdx === chList.length - 1;
  $("chEdit").classList.toggle("hidden", !isAdmin);
  $("chBody").textContent = "Загружаю…";
  const token = ++chToken;
  const html = await loadText(ch.id);
  const secrets = await loadSecrets(ch.id, html);
  if (token !== chToken) return;   // успели перелистнуть
  $("chBody").textContent = "";
  if (html) {
    const { wrap, body } = richView(html);
    showSecrets(body, secrets);
    $("chBody").append(wrap);
  } else $("chBody").append(el("p", "muted", "Текст главы пока пуст."));
  $("chModal").querySelector(".modal-box").scrollTop = 0;
}
function openChapter(ch) {
  chList = kids(ch.parentId, "chapter");
  chIdx = Math.max(0, chList.findIndex((c) => c.id === ch.id));
  show("chModal");
  showChapter();
}
const step = (d) => {
  const n = chIdx + d;
  if (n < 0 || n >= chList.length) return;
  chIdx = n; showChapter();
};
$("chPrev").onclick = () => step(-1);
$("chNext").onclick = () => step(1);
$("chEdit").onclick = () => { const c = chList[chIdx]; hide("chModal"); openChapterEditor(c.parentId, c); };
document.addEventListener("keydown", (e) => {
  if ($("chModal").classList.contains("hidden")) return;
  if (e.key === "Escape") hide("chModal");
  if (e.key === "ArrowLeft") step(-1);
  if (e.key === "ArrowRight") step(1);
});

// ───── Редактор главы (Quill подгружается только админам) ─────
let quill = null, ed = null, draft = null;
async function getQuill() {
  if (quill) return quill;
  if (!window.Quill) {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://cdn.jsdelivr.net/npm/quill@2.0.2/dist/quill.snow.css";
    document.head.prepend(css);   // раньше main.css, как в остальных редакторах
    await new Promise((ok, bad) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/quill@2.0.2/dist/quill.js";
      s.onload = ok;
      s.onerror = () => bad(new Error("не загрузился редактор"));
      document.head.append(s);
    });
  }
  // свой формат «скрытый кусок»: класс ql-sec-<id> (класс на ql- переживает очистку HTML)
  const P = Quill.import("parchment");
  Quill.register(new P.ClassAttributor("ql-sec", "ql-sec", { scope: P.Scope.INLINE }), true);
  quill = createAnketaEditor("#quill", (t) => { $("edStatus").textContent = t; });
  // кнопка 🔒 в панели редактора
  const grp = el("span", "ql-formats");
  const b = el("button", "st-sec-btn", "🔒");
  b.type = "button"; b.title = "Скрыть выделенный текст от других";
  b.onclick = openSecretPicker;
  grp.append(b);
  quill.getModule("toolbar").container.append(grp);
  return quill;
}
async function openChapterEditor(parentId, ch) {
  if (draft) { draft.stop(); draft = null; }
  ed = { id: ch ? ch.id : "", parentId, secrets: {}, loaded: [] };
  $("edHead").textContent = T.chapter[ch ? 1 : 0];
  $("edName").value = ch ? ch.name : "";
  $("edErr").textContent = ""; $("edStatus").textContent = "Открываю редактор…";
  $("edDel").classList.toggle("hidden", !ch);
  $("edSave").disabled = true;
  show("edModal");
  try {
    const q = await getQuill();
    q.setText("");
    const html = ch ? await loadText(ch.id) : "";
    if (ch) secCache.delete(ch.id);   // свежие скрытые куски: вдруг правил другой админ
    const secrets = ch ? await loadSecrets(ch.id, html, true) : {};
    for (const [id, s] of Object.entries(secrets)) ed.secrets[id] = { uids: s.uids || [], names: s.names || [] };
    ed.loaded = Object.keys(secrets);
    if (html) setEditorHtml(q, fillSecrets(html, secrets));
    // Черновик главы: у правки — свой для главы, у новой — для ветки, куда она добавляется
    draft = startDraft({
      key: "chapter:" + (ch ? ch.id : "new:" + parentId), uid: me.user.uid, quill: q, ids: ["edName"], after: $("edHead"),
      extra: { get: () => ed.secrets, set: (v) => { ed.secrets = v || {}; } }
    });
    $("edStatus").textContent = "";
    $("edSave").disabled = false;
  } catch (e) { $("edStatus").textContent = "Ошибка: " + e.message; }
}
$("edSave").onclick = async () => {
  const name = $("edName").value.trim();
  const { empty, html: full } = readEditor(quill);
  const { html, parts } = splitSecrets(full);
  if (!name) { $("edErr").textContent = "Нужно название главы."; return; }
  if (empty) { $("edErr").textContent = "Текст главы пустой."; return; }
  $("edSave").disabled = true;
  try {
    const batch = writeBatch(db);
    let id = ed.id;
    if (id) batch.update(doc(db, "story", id), { name, updatedAt: serverTimestamp() });
    else {
      const ref = doc(collection(db, "story"));
      id = ref.id;
      batch.set(ref, { type: "chapter", parentId: ed.parentId, name, desc: "", image: "", order: Date.now(), createdAt: serverTimestamp() });
    }
    batch.set(doc(db, "storyText", id), { html });
    const sec = {};
    for (const [sid, p] of Object.entries(parts)) {
      const s = ed.secrets[sid] || { uids: [], names: [] };
      sec[sid] = { chapterId: id, parts: p, uids: s.uids, names: s.names };
      batch.set(doc(db, "storySecret", sid), sec[sid]);
    }
    for (const sid of ed.loaded) if (!parts[sid]) batch.delete(doc(db, "storySecret", sid));   // кусок открыли или стёрли
    await batch.commit();
    if (draft) { draft.clear(); draft = null; }
    textCache.set(id, html);
    secCache.set(id, sec);
    hide("edModal");
    await load();
    change(render);
    if (ed.id) openChapter(get(id));   // правили существующую — возвращаемся к чтению
  } catch (e) {
    $("edErr").textContent = "Не удалось сохранить: " + e.message;
    $("edSave").disabled = false;
  }
};
$("edDel").onclick = async () => {
  const it = get(ed.id);
  if (!it || !confirm(T.chapter[2])) return;
  hide("edModal");
  if (draft) { draft.clear(); draft = null; }
  await removeItem(it);
};

// ───── Окно «кому показать скрытый кусок» ─────
let pk = null, players = null;   // pk = { range, id, isNew }
async function loadPlayers() {
  if (players) return players;
  const s = await getDocs(collection(db, "users"));
  players = s.docs.filter((d) => (d.data().role || "player") === "player")
    .map((d) => ({ uid: d.id, nick: d.data().nick || "?" }))
    .sort((a, b) => a.nick.localeCompare(b.nick));
  return players;
}
async function openSecretPicker() {
  const range = quill.getSelection(true);
  const cur = range ? quill.getFormat(range)["ql-sec"] : null;
  if (Array.isArray(cur)) { $("edStatus").textContent = "Выделение задевает разные скрытые куски — выдели что-то одно."; return; }
  if (!cur && (!range || !range.length)) { $("edStatus").textContent = "Сначала выдели текст, который нужно скрыть."; return; }
  pk = { range, id: cur || newSecId(), isNew: !cur };
  const chosen = (ed.secrets[pk.id] || { uids: [], names: [] });
  $("scHead").textContent = pk.isNew ? "Скрыть текст" : "Скрытый текст";
  $("scOk").textContent = pk.isNew ? "Скрыть" : "Сохранить";
  $("scOff").classList.toggle("hidden", pk.isNew);
  $("scErr").textContent = "";
  $("scList").textContent = "Загружаю игроков…";
  show("scModal");
  let list;
  try { list = [...(await loadPlayers())]; }
  catch (e) { $("scList").textContent = ""; $("scErr").textContent = "Не удалось загрузить игроков: " + e.message; return; }
  chosen.uids.forEach((u, i) => { if (!list.some((p) => p.uid === u)) list.push({ uid: u, nick: chosen.names[i] || "?" }); });
  $("scList").textContent = "";
  if (!list.length) $("scList").append(el("p", "muted", "Игроков пока нет — кусок увидят только админы."));
  for (const p of list) {
    const lab = el("label", "check");
    const cb = document.createElement("input");
    cb.type = "checkbox"; cb.value = p.uid; cb.dataset.nick = p.nick;
    cb.checked = chosen.uids.includes(p.uid);
    lab.append(cb, document.createTextNode(p.nick));
    $("scList").append(lab);
  }
}
$("scOk").onclick = () => {
  if (!pk) return;
  const boxes = [...$("scList").querySelectorAll("input:checked")];
  ed.secrets[pk.id] = { uids: boxes.map((b) => b.value), names: boxes.map((b) => b.dataset.nick) };
  if (pk.isNew) quill.formatText(pk.range.index, pk.range.length, "ql-sec", pk.id, "user");
  else if (draft) draft.changed();
  $("edStatus").textContent = "Скрыто. Увидят: " + who(ed.secrets[pk.id]) + ". Не забудь сохранить главу.";
  pk = null;
  hide("scModal");
};
$("scOff").onclick = () => {
  if (!pk) return;
  let pos = 0;   // снять метку со всех кусков этого секрета
  for (const op of quill.getContents().ops) {
    const len = typeof op.insert === "string" ? op.insert.length : 1;
    if (op.attributes && op.attributes["ql-sec"] === pk.id) quill.formatText(pos, len, "ql-sec", false, "user");
    pos += len;
  }
  delete ed.secrets[pk.id];
  $("edStatus").textContent = "Кусок снова виден всем. Не забудь сохранить главу.";
  pk = null;
  hide("scModal");
};

// ───── Закрытие окон (окно с редактором закрывается только крестиком, чтобы не потерять текст) ─────
for (const id of ["chModal", "fmModal", "edModal", "scModal"]) {
  const m = $(id);
  m.onclick = (e) => {
    if (!(e.target.hasAttribute("data-close") || (id !== "edModal" && e.target === m))) return;
    hide(id);
    if (id === "edModal" && draft) { draft.stop(); draft = null; }   // черновик остаётся до следующего открытия
  };
}

// ───── Старт ─────
try { await load(); render(); }
catch (e) { $("stage").textContent = "Не удалось загрузить сюжет: " + e.message; }