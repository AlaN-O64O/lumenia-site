// Страница story.html: сюжеты → папки → акты → главы.
// Все элементы лежат в коллекции story (без текстов). Поле type:
//   section — сюжет на главной странице сюжета (parentId ""). featured — id главы для карточки ("" — самая свежая)
//   folder  — папка внутри сюжета или другой папки (старый тип "branch" читается как папка)
//   act     — акт: name — короткое название («Акт III»), title — полное. Внутри только главы.
//             Раскрывается на месте; открыть можно сразу несколько.
//   chapter — глава (parentId — акт): kind (chapter | filler), num («14», «02.1»), name — подпись «Глава 14»
//             (собирается сама из kind и num), title — полное название, desc, dot — свой цвет точки,
//             heroes — участники [{ id, name, avatar }] (на карточке берутся свежие из characters)
// Тексты глав: storyText/<id главы> = { html: полная версия, short: краткая }, грузятся по клику.
// Скрытые куски глав — storySecret (см. раздел «Скрытый текст» ниже).
import { userReady } from "../core/header.js";
import { db } from "../core/firebase.js";
import { collection, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch, serverTimestamp, query, where } from "../core/sdk/firestore.js";
import { pickFiles, uploadImage } from "../lib/cloudinary.js";
import { $, el } from "../lib/dom.js";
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

// ★ Картинка-заглушка для сюжетов, папок и актов без своей картинки. Чтобы поставить свою —
// замени файл public/img/default-story.webp (имя оставь то же). Нет файла — покажется первая буква названия.
const DEFAULT_PIC = "/img/default-story.webp";

// Виды глав. dot — цвет точки по умолчанию ("" — цвет темы). Свой цвет можно выбрать у каждой главы.
const KINDS = { chapter: { label: "Глава", dot: "" }, filler: { label: "Филлер", dot: "#ff8fc8" } };
const kindOf = (c) => KINDS[c.kind] || KINDS.chapter;
const chLabel = (c) => kindOf(c).label + (c.num ? " " + c.num : "");   // «Глава 14», «Филлер 02.1»
const COLOR = /^#[0-9a-fA-F]{6}$/;
const dotOf = (c) => (COLOR.test(c.dot || "") ? c.dot : kindOf(c).dot);

const T = {   // [новый, правка, вопрос при удалении]
  section: ["Новый сюжет", "Править сюжет", "Удалить сюжет? Всё внутри — папки, акты и главы — пропадёт."],
  folder: ["Новая папка", "Править папку", "Удалить папку? Всё внутри — папки, акты и главы — пропадёт."],
  act: ["Новый акт", "Править акт", "Удалить акт? Все его главы пропадут."],
  chapter: ["Новая глава", "Править главу", "Удалить главу?"]
};

// ───── Данные ─────
let items = [];
let path = [];   // где мы: [id сюжета, id папки, id вложенной папки…]
const byOrder = (a, b) => (a.order || 0) - (b.order || 0);
const get = (id) => items.find((i) => i.id === id);
const kids = (parentId, type) => items.filter((i) => i.type === type && i.parentId === parentId).sort(byOrder);
const ms = (i) => (i.createdAt && i.createdAt.toMillis ? i.createdAt.toMillis() : 0);
const isNew = (c) => Date.now() - ms(c) < 7 * 864e5;   // «НОВОЕ» — глава моложе недели
// картинки с Cloudinary просим уменьшенными (быстрее грузятся). Если картинки вдруг пропадут — верни: return u;
const small = (u, w) => (u && u.includes("/upload/") ? u.replace("/upload/", "/upload/w_" + w + ",c_limit,q_auto,f_auto/") : u);
const day = (t) => (t && t.toDate ? t.toDate().toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }) : "");
const plural = (n, f) => {
  const a = n % 10, b = n % 100;
  return n + " " + (a === 1 && b !== 11 ? f[0] : a >= 2 && a <= 4 && (b < 12 || b > 14) ? f[1] : f[2]);
};

async function load() {
  const snap = await getDocs(collection(db, "story"));
  items = snap.docs.map((d) => {
    const x = { id: d.id, ...d.data() };
    if (x.type === "branch") x.type = "folder";   // ветки старой версии страницы — это папки
    return x;
  });
}

// Раскрытые акты помним до закрытия вкладки
const open = new Set((() => { try { return JSON.parse(sessionStorage.getItem("lum_story_open") || "[]"); } catch (e) { return []; } })());
const saveOpen = () => { try { sessionStorage.setItem("lum_story_open", JSON.stringify([...open])); } catch (e) { /* ничего */ } };

// ───── Дерево ─────
const actOf = (c) => { const a = get(c.parentId); return a && a.type === "act" ? a : null; };
function sectionOf(item) {
  let x = item;
  while (x && x.type !== "section") x = get(x.parentId);
  return x || null;
}
function chaptersIn(id) {   // все главы внутри (в актах на любой глубине)
  const out = [];
  const walk = (pid) => {
    for (const k of items) {
      if (k.parentId !== pid) continue;
      if (k.type === "chapter") { if (actOf(k)) out.push(k); } else walk(k.id);
    }
  };
  walk(id);
  return out;
}
function subtree(id) {   // id и всё, что внутри
  const out = [id];
  for (const k of items) if (k.parentId === id) out.push(...subtree(k.id));
  return out;
}
// Глава на карточке сюжета: выбранная админом, а если не выбрана — самая свежая
function featuredOf(sec) {
  const list = chaptersIn(sec.id);
  return list.find((c) => c.id === sec.featured) || list.reduce((best, c) => (!best || ms(c) > ms(best) ? c : best), null);
}
// «Бездна: Акт III — Глава 14» (если акт не в папке — «Акт III — Глава 14»)
function whereLine(c) {
  const a = actOf(c);
  if (!a) return chLabel(c);
  const f = get(a.parentId);
  return (f && f.type === "folder" ? f.name + ": " : "") + a.name + " — " + chLabel(c);
}
function currentLine(sec) {
  const cur = featuredOf(sec);
  if (!cur) return null;
  const line = el("div", "st-cur");
  line.append(el("span", "st-cur-lab", "Сейчас: "), document.createTextNode(whereLine(cur)));
  if (isNew(cur)) line.append(el("span", "st-new", "НОВОЕ"));
  if (cur.title) line.append(el("div", "st-cur-t", cur.title));
  return line;
}

// ───── Участники глав (кружки с аватарками) ─────
// Свежие имена и аватарки берём из characters одним запросом и только если у каких-то глав есть участники
let chars = null, charsP = null;   // id → { id, name, avatar }
function loadChars() {
  if (!charsP) {
    charsP = getDocs(query(collection(db, "characters"), where("archived", "==", false)))
      .then((s) => new Map(s.docs.map((d) => [d.id, { id: d.id, name: d.data().name || "?", avatar: d.data().avatar || "" }])))
      .catch(() => new Map())
      .then((m) => { chars = m; return m; });
  }
  return charsP;
}
const heroNow = (h) => (chars && chars.get(h.id)) || h;
function heroAva(h) {
  const x = heroNow(h);
  const s = el("span", "st-hero");
  s.title = x.name || "";
  const letter = () => (x.name || "?")[0].toUpperCase();
  if (x.avatar && x.avatar.startsWith("https://")) {
    const img = document.createElement("img");
    img.alt = ""; img.loading = "lazy"; img.decoding = "async";
    img.src = small(x.avatar, 80);
    img.onerror = () => img.replaceWith(letter());
    s.append(img);
  } else s.textContent = letter();
  return s;
}
function heroRow(list, max = 5) {
  const row = el("div", "st-heroes");
  list.slice(0, max).forEach((h) => row.append(heroAva(h)));
  if (list.length > max) {
    const more = el("span", "st-hero st-hero-more", "+" + (list.length - max));
    more.title = list.slice(max).map((h) => heroNow(h).name).join(", ");
    row.append(more);
  }
  return row;
}

// ───── Мелкие кусочки интерфейса ─────
function thumb(item, cls, w) {
  const d = el("div", cls);
  const img = document.createElement("img");
  img.alt = ""; img.loading = "lazy"; img.decoding = "async";
  img.src = item.image ? small(item.image, w) : DEFAULT_PIC;
  img.onerror = () => { img.remove(); d.textContent = (item.name || "?")[0]; };
  d.append(img);
  return d;
}
function press(node, fn) {   // div как кнопка: клик и Enter
  node.setAttribute("role", "button"); node.tabIndex = 0;
  node.onclick = fn;
  node.onkeydown = (e) => { if (e.target === node && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); fn(); } };
}
function adminTools(item, vertical) {
  if (!isAdmin) return null;
  const box = el("div", "st-tools");
  const mk = (txt, title, fn) => {
    const b = el("button", "st-tool", txt);
    b.type = "button"; b.title = title;
    b.onclick = (e) => { e.stopPropagation(); fn(); };
    b.onkeydown = (e) => e.stopPropagation();
    return b;
  };
  box.append(
    mk(vertical ? "▲" : "◀", vertical ? "Выше" : "Левее", () => move(item, -1)),
    mk(vertical ? "▼" : "▶", vertical ? "Ниже" : "Правее", () => move(item, 1)),
    mk("✎", "Править", () => (item.type === "chapter" ? openChapterEditor(item.parentId, item) : openForm(item.type, item.parentId, item)))
  );
  return box;
}
function addTile(parent, label, fn) {
  if (!isAdmin) return;
  const a = el("div", "st-add", label);
  press(a, fn);
  parent.append(a);
}

// ───── Переходы между уровнями (кнопка «назад» в браузере тоже работает) ─────
const readHash = () => decodeURIComponent(location.hash.slice(1)).split("/").filter(Boolean);
function go(newPath) {
  history.pushState(null, "", newPath.length ? "#" + newPath.join("/") : location.pathname + location.search);
  change(() => { path = newPath; render(); });
}
window.addEventListener("popstate", () => change(() => { path = readHash(); render(); }));
// Оставляем от пути только то, что существует: сюжет, а под ним цепочка папок
function fixPath() {
  const ok = [];
  for (const id of path) {
    const it = get(id);
    const parent = ok.length ? ok[ok.length - 1] : "";
    if (!it || it.parentId !== parent || it.type !== (ok.length ? "folder" : "section")) break;
    ok.push(id);
  }
  path = ok;
}

function chip(label, fn, vtName, current) {
  const b = el("button", "crumb" + (current ? " cur" : ""), label);
  b.type = "button";
  if (vtName) b.style.viewTransitionName = vtName;
  if (fn && !current) b.onclick = fn;
  return b;
}
function renderCrumbs() {
  const crumbs = $("crumbs");
  crumbs.textContent = "";
  crumbs.classList.toggle("hidden", !path.length);
  if (!path.length) return;
  crumbs.append(chip("‹ Разделы", () => go([])));
  path.forEach((id, i) => {
    const last = i === path.length - 1;
    crumbs.append(el("span", "crumb-sep", "›"), chip(get(id).name, last ? null : () => go(path.slice(0, i + 1)), "v" + id, last));
  });
}

// ───── Карточки ─────
// Сюжет или папка: большая карточка с картинкой, по нажатию — внутрь
function card(it) {
  const c = el("div", "st-card" + (it.type === "folder" ? " is-folder" : ""));
  c.style.viewTransitionName = "v" + it.id;
  const info = el("div", "st-card-info");
  info.append(el("div", "st-name", it.name));
  if (it.desc) info.append(el("div", "st-desc st-clamp", it.desc));
  if (it.type === "section") { const cur = currentLine(it); if (cur) info.append(cur); }
  c.append(thumb(it, "st-card-pic", 600), info);
  if (it.type === "folder") c.append(el("span", "st-badge", "Папка"));
  const tools = adminTools(it, !wide.matches);
  if (tools) c.append(tools);
  press(c, () => go([...path, it.id]));
  return c;
}

// Акт: полоса с картинкой, по нажатию раскрывается и показывает главы
function actBlock(a) {
  const chs = kids(a.id, "chapter");
  const on = open.has(a.id);
  const box = el("section", "st-act" + (on ? " open" : ""));
  box.style.viewTransitionName = "v" + a.id;
  const head = el("div", "st-act-head");
  head.setAttribute("aria-expanded", String(on));
  const info = el("div", "st-act-info");
  const name = el("div", "st-act-name" + (a.title ? "" : " solo"), a.name);
  if (chs.some(isNew)) name.append(el("span", "st-new", "НОВОЕ"));
  info.append(name);
  if (a.title) info.append(el("div", "st-act-title", a.title));
  if (a.desc) info.append(el("div", "st-desc st-clamp", a.desc));
  info.append(el("div", "st-act-count", chs.length ? plural(chs.length, ["глава", "главы", "глав"]) : "Глав пока нет"));
  head.append(thumb(a, "st-act-pic", 500), info, el("span", "st-chev", "›"));
  const tools = adminTools(a, true);
  if (tools) head.append(tools);
  press(head, () => {
    const now = !open.has(a.id);
    if (now) open.add(a.id); else open.delete(a.id);
    saveOpen();
    box.classList.toggle("open", now);
    head.setAttribute("aria-expanded", String(now));
  });

  const body = el("div", "st-act-body");
  const inner = el("div", "st-act-inner");
  const grid = el("div", "st-chaps");
  chs.forEach((c, i) => grid.append(chapterCard(c, i === chs.length - 1)));
  if (!chs.length && !isAdmin) inner.append(el("p", "muted", "Глав пока нет."));
  addTile(grid, "+ Добавить главу", () => openChapterEditor(a.id, null));
  if (grid.childElementCount) inner.append(grid);
  body.append(inner);
  box.append(head, body);
  return box;
}

function chapterCard(c, last) {
  const k = el("div", "st-chap" + (c.kind === "filler" ? " filler" : "") + (last ? " cur" : ""));
  k.style.viewTransitionName = "v" + c.id;
  const dot = dotOf(c);
  if (dot) k.style.setProperty("--dot", dot);
  const top = el("div", "st-chap-top");
  top.append(el("span", "st-dot"), el("span", "st-chap-n", chLabel(c)));
  if (isNew(c)) top.append(el("span", "st-new", "НОВОЕ"));
  k.append(top, el("div", "st-chap-t", c.title || c.name));
  if (c.desc) k.append(el("div", "st-chap-desc st-clamp", c.desc));
  const foot = el("div", "st-chap-foot");
  if (c.heroes && c.heroes.length) foot.append(heroRow(c.heroes));
  if (c.createdAt) foot.append(el("div", "st-chap-d", day(c.createdAt)));
  k.append(foot);
  const tools = adminTools(c, !wide.matches);
  if (tools) k.append(tools);
  press(k, () => openChapter(c));
  return k;
}

function render() {
  fixPath();
  const stage = $("stage");
  stage.textContent = "";
  renderCrumbs();
  const cur = path.length ? get(path[path.length - 1]) : null;

  if (!cur) {   // главная: сюжеты
    const secs = kids("", "section");
    const grid = el("div", "st-grid");
    secs.forEach((s) => grid.append(card(s)));
    addTile(grid, "+ Добавить сюжет", () => openForm("section", "", null));
    if (!secs.length && !isAdmin) stage.append(el("p", "muted", "Сюжет скоро появится."));
    if (grid.childElementCount) stage.append(grid);
    return;
  }

  if (cur.desc) stage.append(el("p", "st-desc st-head-desc", cur.desc));
  const folders = kids(cur.id, "folder"), acts = kids(cur.id, "act");
  if (folders.length) {
    const grid = el("div", "st-grid");
    folders.forEach((f) => grid.append(card(f)));
    stage.append(grid);
  }
  if (acts.length) {
    const list = el("div", "st-acts");
    acts.forEach((a) => list.append(actBlock(a)));
    stage.append(list);
  }
  if (!folders.length && !acts.length && !isAdmin) stage.append(el("p", "muted", "Здесь пока пусто."));
  if (isAdmin) {
    const adds = el("div", "st-adds");
    addTile(adds, "+ Добавить папку", () => openForm("folder", cur.id, null));
    addTile(adds, "+ Добавить акт", () => openForm("act", cur.id, null));
    stage.append(adds);
  }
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
  const ids = subtree(item.id);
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
    // если удалённая глава стояла на карточке сюжета — карточка сама возьмёт самую свежую
    ids.forEach((id) => open.delete(id));
    saveOpen();
    await load();
    change(render);
  } catch (e) { alert("Не удалось удалить: " + e.message); }
}

// ───── Окно сюжета / папки / акта ─────
let fm = null;
const drawImg = () => {
  $("fmImg").classList.toggle("hidden", !fm.image);
  $("fmImgDel").classList.toggle("hidden", !fm.image);
  if (fm.image) $("fmImg").src = small(fm.image, 200);
};
function openForm(type, parentId, item) {
  fm = { id: item ? item.id : "", type, parentId, image: item ? item.image || "" : "" };
  $("fmTitle").textContent = T[type][item ? 1 : 0];
  $("fmName").placeholder = type === "act" ? "Короткое название — например, «Акт III»" : "Название";
  $("fmName").value = item ? item.name : "";
  $("fmFull").classList.toggle("hidden", type !== "act");
  $("fmFull").value = item ? item.title || "" : "";
  $("fmDesc").value = item ? item.desc || "" : "";
  $("fmImgNote").textContent = "Без картинки покажется заглушка.";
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
    if (fm.type === "act") data.title = $("fmFull").value.trim();
    if (fm.id) await updateDoc(doc(db, "story", fm.id), { ...data, updatedAt: serverTimestamp() });
    else {
      if (fm.type === "section") data.featured = "";
      const ref = doc(collection(db, "story"));
      await setDoc(ref, { ...data, order: Date.now(), createdAt: serverTimestamp() });
      if (fm.type === "act") { open.add(ref.id); saveOpen(); }   // новый акт сразу раскрыт — можно добавлять главы
    }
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

// ───── Текст главы ─────
const textCache = new Map();   // id → { html, short }
async function loadText(id) {
  if (textCache.has(id)) return textCache.get(id);
  let t = { html: "", short: "" };
  try {
    const s = await getDoc(doc(db, "storyText", id));
    if (s.exists()) t = { html: s.data().html || "", short: s.data().short || "" };
  } catch (e) { return t; }
  textCache.set(id, t);
  return t;
}

// ───── Скрытый текст ─────
// Админ выделяет кусок главы и жмёт 🔒 — кусок помечается классом ql-sec-<id> (свой формат Quill).
// При сохранении содержимое таких кусков вырезается из storyText (его читают все!) и кладётся в
// storySecret/<id> = { chapterId, parts: [html кусков по порядку], uids: [кому можно], names: [их ники] }.
// Порядок кусков: сначала все из полной версии, потом из краткой.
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
// Сколько кусков каждого секрета в тексте (нужно, чтобы краткая версия брала свои куски после полной)
function countSecrets(html) {
  const seen = new Map();
  if (!html || !html.includes("ql-sec-")) return seen;
  const box = document.createElement("div");
  box.innerHTML = cleanHtml(html);
  for (const n of secretNodes(box)) seen.set(secOf(n), (seen.get(secOf(n)) || 0) + 1);
  return seen;
}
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
// Чтение: вернуть доступные куски на место, остальные закрыть плашкой. seen — сколько кусков уже было раньше
function showSecrets(body, secrets, seen = new Map()) {
  const tagged = new Set();   // подпись «кому видно» — у первого куска каждого секрета в этом тексте
  for (const n of secretNodes(body)) {
    const id = secOf(n), s = secrets[id], i = seen.get(id) || 0;
    seen.set(id, i + 1);
    if (s) {
      n.innerHTML = cleanHtml((s.parts || [])[i] || "");
      n.classList.add("st-secret");
      n.title = "Видят: " + who(s);
      if (!tagged.has(id)) { tagged.add(id); n.prepend(el("span", "st-secret-tag", "🔒 " + who(s))); }
      continue;
    }
    const prev = n.previousSibling;
    if (prev && prev.nodeType === 1 && secOf(prev) === id) { n.remove(); continue; }   // кусок того же секрета вплотную — одной плашки хватит
    n.classList.add("st-secret-locked");
    n.textContent = "🔒 скрыто";
  }
}
// Редактор: вставить скрытые куски обратно в текст
function fillSecrets(html, secrets, seen = new Map()) {
  if (!html.includes("ql-sec-")) return html;
  const box = document.createElement("div");
  box.innerHTML = cleanHtml(html);
  for (const n of secretNodes(box)) {
    const id = secOf(n), i = seen.get(id) || 0;
    seen.set(id, i + 1);
    n.innerHTML = secrets[id] ? cleanHtml((secrets[id].parts || [])[i] || "") : "";
  }
  return box.innerHTML;
}
// Сохранение: вырезать скрытые куски из текста → { html: открытый текст }, куски дописываются в parts { id: [html...] }
function splitSecrets(html, parts) {
  if (!html.includes("ql-sec-")) return html;
  const box = document.createElement("div");
  box.innerHTML = html;
  for (const n of secretNodes(box)) {
    (parts[secOf(n)] ||= []).push(cleanHtml(n.innerHTML));
    n.textContent = "";
  }
  return box.innerHTML;
}

// ───── Чтение главы: полная или краткая версия ─────
let chList = [], chIdx = 0, chToken = 0;
let mode = (() => { try { return localStorage.getItem("lum_story_mode") === "short" ? "short" : "full"; } catch (e) { return "full"; } })();
async function showChapter() {
  const ch = chList[chIdx];
  $("chTitle").textContent = ch.title || ch.name;
  $("chMeta").textContent = whereLine(ch) + " · " + (chIdx + 1) + " из " + chList.length + (ch.createdAt ? " · " + day(ch.createdAt) : "");
  const dot = dotOf(ch);
  $("chModal").style.setProperty("--dot", dot || "var(--accent)");
  $("chHeroes").textContent = "";
  if (ch.heroes && ch.heroes.length) $("chHeroes").append(el("span", "muted", "В главе:"), heroRow(ch.heroes, 12));
  $("chPrev").disabled = chIdx === 0;
  $("chNext").disabled = chIdx === chList.length - 1;
  $("chEdit").classList.toggle("hidden", !isAdmin);
  const token = ++chToken;
  if (!textCache.has(ch.id)) { $("chModes").classList.add("hidden"); $("chBody").textContent = "Загружаю…"; }
  const t = await loadText(ch.id);
  const secrets = await loadSecrets(ch.id, t.html + t.short);
  if (token !== chToken) return;   // успели перелистнуть
  const m = t.short ? mode : "full";
  $("chModes").classList.toggle("hidden", !t.short);
  $("chFull").classList.toggle("on", m === "full");
  $("chShort").classList.toggle("on", m === "short");
  const html = m === "short" ? t.short : t.html;
  $("chBody").textContent = "";
  if (html) {
    const { wrap, body } = richView(html);
    showSecrets(body, secrets, m === "short" ? countSecrets(t.html) : new Map());
    $("chBody").append(wrap);
  } else $("chBody").append(el("p", "muted", m === "short" ? "Краткая версия пока пуста." : "Текст главы пока пуст."));
}
function setMode(m) {
  if (mode === m) return;
  mode = m;
  try { localStorage.setItem("lum_story_mode", m); } catch (e) { /* ничего */ }
  showChapter();
}
$("chFull").onclick = () => setMode("full");
$("chShort").onclick = () => setMode("short");
function openChapter(ch) {
  chList = kids(ch.parentId, "chapter");
  chIdx = Math.max(0, chList.findIndex((c) => c.id === ch.id));
  show("chModal");
  showChapter();
  $("chModal").querySelector(".modal-box").scrollTop = 0;
}
const step = (d) => {
  const n = chIdx + d;
  if (n < 0 || n >= chList.length) return;
  chIdx = n; showChapter();
  $("chModal").querySelector(".modal-box").scrollTop = 0;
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
// Два редактора: полная версия (#quill) и краткая (#quillShort), переключаются вкладками.
let quill = null, quillShort = null, ed = null, draft = null;
async function getQuill() {
  if (quill) return;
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
  const status = (t) => { $("edStatus").textContent = t; };
  quill = createAnketaEditor("#quill", status);
  quillShort = createAnketaEditor("#quillShort", status);
  for (const q of [quill, quillShort]) {   // кнопка 🔒 в панели каждого редактора
    const grp = el("span", "ql-formats");
    const b = el("button", "st-sec-btn", "🔒");
    b.type = "button"; b.title = "Скрыть выделенный текст от других";
    b.onclick = () => openSecretPicker(q);
    grp.append(b);
    q.getModule("toolbar").container.append(grp);
  }
  quillShort.on("text-change", (d, old, source) => { if (source !== "silent" && draft) draft.changed(); });
}
function setTab(t) {
  ed.tab = t;
  $("edFullWrap").classList.toggle("hidden", t !== "full");
  $("edShortWrap").classList.toggle("hidden", t !== "short");
  $("edTabFull").classList.toggle("on", t === "full");
  $("edTabShort").classList.toggle("on", t === "short");
}
$("edTabFull").onclick = () => setTab("full");
$("edTabShort").onclick = () => setTab("short");
const edLabel = () => { $("edPreview").textContent = "На карточке: " + chLabel({ kind: $("edKind").value, num: $("edNum").value.trim() }); };
$("edKind").addEventListener("change", edLabel);
$("edNum").addEventListener("input", edLabel);
const syncDot = () => { $("edDot").disabled = !$("edDotOn").checked; };
$("edDotOn").addEventListener("change", syncDot);

// Подсказка номера для новой главы: следующий после последней главы этого акта (01 → 02)
function nextNum(actId) {
  const last = kids(actId, "chapter").filter((c) => c.kind !== "filler" && /^\d+$/.test(c.num || "")).pop();
  if (!last) return "";
  return String(+last.num + 1).padStart(last.num.length, "0");
}

// Участники: список персонажей с галочками
function drawHeroSum() {
  $("edHeroSum").textContent = ed.heroes.length ? ed.heroes.map((h) => heroNow(h).name).join(", ") : "никого";
}
function drawHeroPick() {
  const box = $("edHeroList");
  box.textContent = "";
  if (!chars) { box.append(el("p", "muted", "Загружаю персонажей…")); return; }
  const f = $("edHeroSearch").value.trim().toLowerCase();
  const list = [...chars.values()];
  for (const h of ed.heroes) if (!chars.has(h.id)) list.push(h);   // персонаж в архиве — всё равно показываем
  list.sort((a, b) => a.name.localeCompare(b.name));
  let shown = 0;
  for (const h of list) {
    if (f && !h.name.toLowerCase().includes(f)) continue;
    shown++;
    const lab = el("label", "check st-hero-opt");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = ed.heroes.some((x) => x.id === h.id);
    cb.onchange = () => {
      if (cb.checked) ed.heroes.push({ id: h.id, name: h.name, avatar: h.avatar || "" });
      else ed.heroes = ed.heroes.filter((x) => x.id !== h.id);
      drawHeroSum();
      if (draft) draft.changed();
    };
    lab.append(cb, heroAva(h), document.createTextNode(h.name));
    box.append(lab);
  }
  if (!shown) box.append(el("p", "muted", f ? "Никого не нашлось." : "Персонажей пока нет."));
}
$("edHeroSearch").addEventListener("input", drawHeroPick);

async function openChapterEditor(actId, ch) {
  if (draft) { draft.stop(); draft = null; }
  ed = { id: ch ? ch.id : "", parentId: actId, secrets: {}, loaded: [], heroes: ch && ch.heroes ? ch.heroes.map((h) => ({ ...h })) : [], tab: "full" };
  const sec = sectionOf(get(actId));
  $("edHead").textContent = T.chapter[ch ? 1 : 0];
  $("edKind").value = ch && ch.kind === "filler" ? "filler" : "chapter";
  $("edNum").value = ch ? ch.num || "" : nextNum(actId);
  $("edTitle").value = ch ? ch.title || ch.name || "" : "";
  $("edDesc").value = ch ? ch.desc || "" : "";
  $("edDotOn").checked = !!(ch && COLOR.test(ch.dot || ""));
  $("edDot").value = ch && COLOR.test(ch.dot || "") ? ch.dot : "#8fb4ff";
  syncDot();
  $("edFeat").checked = !!(ch && sec && sec.featured === ch.id);
  $("edFeatText").textContent = "Показывать на карточке сюжета" + (sec ? " «" + sec.name + "»" : "");
  $("edHeroSearch").value = "";
  $("edHeroBox").open = false;
  edLabel();
  drawHeroSum();
  drawHeroPick();
  loadChars().then(() => { if (ed) { drawHeroPick(); drawHeroSum(); } });
  $("edErr").textContent = ""; $("edStatus").textContent = "Открываю редактор…";
  $("edDel").classList.toggle("hidden", !ch);
  $("edSave").disabled = true;
  show("edModal");
  try {
    await getQuill();
    setTab("full");
    quill.setText(""); quillShort.setText("");
    const t = ch ? await loadText(ch.id) : { html: "", short: "" };
    if (ch) secCache.delete(ch.id);   // свежие скрытые куски: вдруг правил другой админ
    const secrets = ch ? await loadSecrets(ch.id, t.html + t.short, true) : {};
    for (const [id, s] of Object.entries(secrets)) ed.secrets[id] = { uids: s.uids || [], names: s.names || [] };
    ed.loaded = Object.keys(secrets);
    const seen = new Map();   // куски краткой версии идут после кусков полной
    if (t.html) setEditorHtml(quill, fillSecrets(t.html, secrets, seen));
    if (t.short) setEditorHtml(quillShort, fillSecrets(t.short, secrets, seen));
    // Черновик главы: у правки — свой для главы, у новой — для акта, куда она добавляется
    draft = startDraft({
      key: "chapter:" + (ch ? ch.id : "new:" + actId), uid: me.user.uid, quill, after: $("edHead"),
      ids: ["edKind", "edNum", "edTitle", "edDesc", "edDotOn", "edDot", "edFeat"],
      extra: {
        get: () => ({ s: ed.secrets, h: ed.heroes, short: quillShort.getContents().ops }),
        set: (v) => {
          if (!v) return;
          ed.secrets = v.s || {};
          ed.heroes = v.h || [];
          if (v.short) quillShort.setContents(v.short, "silent");
          edLabel(); syncDot(); drawHeroSum(); drawHeroPick();
        }
      }
    });
    $("edStatus").textContent = "";
    $("edSave").disabled = false;
  } catch (e) { $("edStatus").textContent = "Ошибка: " + e.message; }
}
$("edSave").onclick = async () => {
  const title = $("edTitle").value.trim();
  if (!title) { $("edErr").textContent = "Нужно название главы."; return; }
  const kind = $("edKind").value === "filler" ? "filler" : "chapter";
  const num = $("edNum").value.trim();
  const parts = {};
  const html = splitSecrets(readEditor(quill).html, parts);
  const short = splitSecrets(readEditor(quillShort).html, parts);
  const dot = $("edDotOn").checked && COLOR.test($("edDot").value) ? $("edDot").value : "";
  const heroes = ed.heroes.map((h) => ({ id: h.id, name: heroNow(h).name || "?", avatar: heroNow(h).avatar || "" }));
  const data = { type: "chapter", parentId: ed.parentId, name: chLabel({ kind, num }), title, kind, num, desc: $("edDesc").value.trim(), dot, heroes, image: "" };
  $("edSave").disabled = true;
  try {
    const batch = writeBatch(db);
    let id = ed.id;
    if (id) batch.update(doc(db, "story", id), { ...data, updatedAt: serverTimestamp() });
    else {
      const ref = doc(collection(db, "story"));
      id = ref.id;
      batch.set(ref, { ...data, order: Date.now(), createdAt: serverTimestamp() });
    }
    batch.set(doc(db, "storyText", id), { html, short });
    const sec = {};
    for (const [sid, p] of Object.entries(parts)) {
      const s = ed.secrets[sid] || { uids: [], names: [] };
      sec[sid] = { chapterId: id, parts: p, uids: s.uids, names: s.names };
      batch.set(doc(db, "storySecret", sid), sec[sid]);
    }
    for (const sid of ed.loaded) if (!parts[sid]) batch.delete(doc(db, "storySecret", sid));   // кусок открыли или стёрли
    // какая глава стоит на карточке сюжета
    const s = sectionOf(get(ed.parentId));
    if (s) {
      const want = $("edFeat").checked;
      if (want && s.featured !== id) batch.update(doc(db, "story", s.id), { featured: id });
      else if (!want && s.featured === id) batch.update(doc(db, "story", s.id), { featured: "" });
    }
    await batch.commit();
    if (draft) { draft.clear(); draft = null; }
    textCache.set(id, { html, short });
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
let pk = null, players = null;   // pk = { q, range, id, isNew }
async function loadPlayers() {
  if (players) return players;
  const s = await getDocs(collection(db, "users"));
  players = s.docs.filter((d) => (d.data().role || "player") === "player")
    .map((d) => ({ uid: d.id, nick: d.data().nick || "?" }))
    .sort((a, b) => a.nick.localeCompare(b.nick));
  return players;
}
async function openSecretPicker(q) {
  const range = q.getSelection(true);
  const cur = range ? q.getFormat(range)["ql-sec"] : null;
  if (Array.isArray(cur)) { $("edStatus").textContent = "Выделение задевает разные скрытые куски — выдели что-то одно."; return; }
  if (!cur && (!range || !range.length)) { $("edStatus").textContent = "Сначала выдели текст, который нужно скрыть."; return; }
  pk = { q, range, id: cur || newSecId(), isNew: !cur };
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
  if (pk.isNew) pk.q.formatText(pk.range.index, pk.range.length, "ql-sec", pk.id, "user");
  else if (draft) draft.changed();
  $("edStatus").textContent = "Скрыто. Увидят: " + who(ed.secrets[pk.id]) + ". Не забудь сохранить главу.";
  pk = null;
  hide("scModal");
};
$("scOff").onclick = () => {
  if (!pk) return;
  for (const q of [quill, quillShort]) {   // снять метку со всех кусков этого секрета в обеих версиях
    let pos = 0;
    for (const op of q.getContents().ops) {
      const len = typeof op.insert === "string" ? op.insert.length : 1;
      if (op.attributes && op.attributes["ql-sec"] === pk.id) q.formatText(pos, len, "ql-sec", false, "user");
      pos += len;
    }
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
try {
  await load();
  path = readHash();
  render();
  // у каких-то глав есть участники — подтянем их свежие аватарки
  if (items.some((c) => c.heroes && c.heroes.length)) loadChars().then(render);
} catch (e) { $("stage").textContent = "Не удалось загрузить сюжет: " + e.message; }
