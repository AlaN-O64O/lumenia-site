// Страница story.html: разделы → ветки → хронология глав.
// Данные: коллекция story (разделы, ветки, главы без текста) и storyText (тексты глав, грузятся по клику).
import { userReady } from "../core/header.js";
import { db } from "../core/firebase.js";
import { collection, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch, serverTimestamp } from "../core/sdk/firestore.js";
import { pickFiles, uploadImage } from "../lib/cloudinary.js";
import { $, el, fmt } from "../lib/dom.js";
import { richView } from "../lib/rich-view.js";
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
  if (token !== chToken) return;   // успели перелистнуть
  $("chBody").textContent = "";
  $("chBody").append(html ? richView(html).wrap : el("p", "muted", "Текст главы пока пуст."));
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
  quill = createAnketaEditor("#quill", (t) => { $("edStatus").textContent = t; });
  return quill;
}
async function openChapterEditor(parentId, ch) {
  if (draft) { draft.stop(); draft = null; }
  ed = { id: ch ? ch.id : "", parentId };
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
    if (html) setEditorHtml(q, html);
    // Черновик главы: у правки — свой для главы, у новой — для ветки, куда она добавляется
    draft = startDraft({
      key: "chapter:" + (ch ? ch.id : "new:" + parentId), uid: me.user.uid, quill: q, ids: ["edName"], after: $("edHead")
    });
    $("edStatus").textContent = "";
    $("edSave").disabled = false;
  } catch (e) { $("edStatus").textContent = "Ошибка: " + e.message; }
}
$("edSave").onclick = async () => {
  const name = $("edName").value.trim();
  const { empty, html } = readEditor(quill);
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
    await batch.commit();
    if (draft) { draft.clear(); draft = null; }
    textCache.set(id, html);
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

// ───── Закрытие окон (окно с редактором закрывается только крестиком, чтобы не потерять текст) ─────
for (const id of ["chModal", "fmModal", "edModal"]) {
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