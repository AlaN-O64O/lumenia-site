// Страница world.html
import { userReady } from "../core/header.js";
import { db } from "../core/firebase.js";
import { collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from "../core/sdk/firestore.js";
import { pickFiles, uploadImage } from "../lib/cloudinary.js";
import { $ } from "../lib/dom.js";

const show = (id) => $(id).classList.remove("hidden");
const hide = (id) => $(id).classList.add("hidden");
const hint = (t) => { $("hint").textContent = t || ""; };

const wide = window.matchMedia("(min-width: 800px)");
wide.onchange = () => location.reload();

const me = await userReady;
const isAdmin = !!(me && me.isAdmin);

let locs = [], editMode = false, placing = null, ed = null;
let iw = 1, ih = 1, s = 1, s0 = 1, tx = 0, ty = 0;
const vp = $("viewport"), stage = $("mapStage"), img = $("mapImg");

const paintIco = (el, l) => {
  el.textContent = "";
  el.style.backgroundImage = l.icon ? "url(" + JSON.stringify(l.icon) + ")" : "";
  if (!l.icon) el.textContent = (l.name || "?")[0];
};

// ---------- Карта: приближение и перетаскивание (только на широком экране) ----------
const apply = () => {
  stage.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + s + ")";
  stage.style.setProperty("--inv", 1 / s);
};
function fit() {
  const vw = vp.clientWidth, vh = vp.clientHeight;
  s0 = Math.min(vw / iw, vh / ih); s = s0;
  tx = (vw - iw * s) / 2; ty = (vh - ih * s) / 2;
  apply();
}
function zoomAt(f, cx, cy) {
  const ns = Math.min(s0 * 10, Math.max(s0, s * f)), k = ns / s;
  tx = cx - (cx - tx) * k; ty = cy - (cy - ty) * k; s = ns; apply();
}
img.onload = () => {
  iw = img.naturalWidth; ih = img.naturalHeight;
  if (wide.matches) { stage.style.width = iw + "px"; stage.style.height = ih + "px"; fit(); }
};
function showMap(url) {
  $("mapWrap").classList.toggle("hidden", !url);
  $("noMap").classList.toggle("hidden", !!url);
  if (url) img.src = url;
}

const toPct = (e) => {
  const r = stage.getBoundingClientRect();
  const c = (v) => Math.max(0, Math.min(100, v));
  return { x: c((e.clientX - r.left) / r.width * 100), y: c((e.clientY - r.top) / r.height * 100) };
};

if (wide.matches) {
  vp.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = vp.getBoundingClientRect();
    zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  $("zIn").onclick = () => zoomAt(1.4, vp.clientWidth / 2, vp.clientHeight / 2);
  $("zOut").onclick = () => zoomAt(1 / 1.4, vp.clientWidth / 2, vp.clientHeight / 2);
  $("zFit").onclick = fit;

  let drag = null, moved = 0;
  vp.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const el = e.target.closest(".pin");
    drag = { x: e.clientX, y: e.clientY, tx, ty, el, pin: editMode && el ? el : null, pos: null };
    moved = 0;
    vp.setPointerCapture(e.pointerId);
  });
  vp.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    moved = Math.max(moved, Math.hypot(dx, dy));
    if (drag.pin) {
      if (moved > 4) {
        drag.pos = toPct(e);
        drag.pin.style.left = drag.pos.x + "%"; drag.pin.style.top = drag.pos.y + "%";
      }
    } else { tx = drag.tx + dx; ty = drag.ty + dy; apply(); }
  });
  vp.addEventListener("pointerup", async (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    try {
      if (d.pin && d.pos) {                       // перетащили точку
        await updateDoc(doc(db, "locations", d.pin.dataset.id), { x: d.pos.x, y: d.pos.y });
        await load();
      } else if (moved < 5) {                     // просто клик
        if (placing && isAdmin) {
          const p = toPct(e), id = placing; placing = null; hint("");
          await updateDoc(doc(db, "locations", id), { x: p.x, y: p.y });
          await load();
        } else if (d.el) {
          openView(locs.find((l) => l.id === d.el.dataset.id));
        } else if (editMode && isAdmin) {
          const p = toPct(e);
          openEditor({ x: p.x, y: p.y });
        }
      }
    } catch (err) { hint("Не удалось сохранить: " + err.message); }
  });
}

// ---------- Рисуем точки и список ----------
function renderPins() {
  const box = $("pins"); box.textContent = "";
  for (const l of locs) {
    if (typeof l.x !== "number" || typeof l.y !== "number") continue;
    const p = document.createElement("div");
    p.className = "pin"; p.dataset.id = l.id; p.dataset.name = l.name;
    p.style.left = l.x + "%"; p.style.top = l.y + "%";
    if (l.icon) p.style.backgroundImage = "url(" + JSON.stringify(l.icon) + ")";
    box.append(p);
  }
}
function renderList() {
  const box = $("list"); box.textContent = "";
  for (const l of locs) {
    const row = document.createElement("div"); row.className = "loc";
    const ico = document.createElement("div"); ico.className = "loc-ico"; paintIco(ico, l);
    const t = document.createElement("div");
    const n = document.createElement("div"); n.className = "loc-name"; n.textContent = l.name;
    const sh = document.createElement("div"); sh.className = "loc-short"; sh.textContent = l.short || "";
    t.append(n, sh); row.append(ico, t);
    row.onclick = () => openView(l);
    box.append(row);
  }
}
async function load() {
  const snap = await getDocs(collection(db, "locations"));
  locs = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name, "ru"));
  renderPins(); renderList();
}

// ---------- Окна ----------
function openView(l) {
  if (!l) return;
  paintIco($("vIcon"), l);
  $("vName").textContent = l.name;
  $("vShort").textContent = l.short || "";
  $("vText").textContent = l.text || "";
  $("vAdmin").classList.toggle("hidden", !isAdmin);
  $("vEdit").onclick = () => openEditor(l);
  show("viewModal");
}
for (const id of ["viewModal", "edModal"]) {
  const m = $(id);
  m.onclick = (e) => { if (e.target === m || e.target.hasAttribute("data-close")) hide(id); };
}

// ---------- Редактор (админы) ----------
const updPos = () => { $("edPos").textContent = ed.x == null ? "На карте не отмечена" : "На карте отмечена"; };
function openEditor(l) {
  ed = { id: l.id || null, x: l.x ?? null, y: l.y ?? null, icon: l.icon || "" };
  $("edTitle").textContent = ed.id ? "Правка локации" : "Новая локация";
  $("edName").value = l.name || "";
  $("edShort").value = l.short || "";
  $("edText").value = l.text || "";
  $("edOrder").value = l.order ?? "";
  $("edErr").textContent = "";
  paintIco($("edIcon"), { icon: ed.icon, name: l.name });
  $("edDel").classList.toggle("hidden", !ed.id);
  updPos();
  hide("viewModal"); show("edModal");
}
async function save() {
  const name = $("edName").value.trim();
  if (!name) { $("edErr").textContent = "Нужно название."; return null; }
  const data = {
    name, short: $("edShort").value.trim(), text: $("edText").value.trim(),
    icon: ed.icon || "", order: Number($("edOrder").value) || 0, x: ed.x, y: ed.y
  };
  try {
    if (ed.id) await updateDoc(doc(db, "locations", ed.id), data);
    else { data.createdAt = serverTimestamp(); ed.id = (await addDoc(collection(db, "locations"), data)).id; }
    await load();
    return ed.id;
  } catch (e) { $("edErr").textContent = "Не удалось сохранить: " + e.message; return null; }
}

if (isAdmin) {
  show("adminBar");
  $("addBtn").onclick = () => openEditor({});
  $("editBtn").onclick = () => {
    editMode = !editMode; placing = null;
    $("editBtn").textContent = "Расставить точки: " + (editMode ? "вкл" : "выкл");
    $("mapWrap").classList.toggle("editing", editMode);
    hint(editMode ? "Клик по карте — новая локация, точки можно перетаскивать." : "");
  };
  $("mapBtn").onclick = async () => {
    const [f] = await pickFiles();
    if (!f) return;
    hint("Загружаю карту…");
    try {
      const url = await uploadImage(f, "map");
      await setDoc(doc(db, "world", "map"), { image: url });
      showMap(url); hint("");
    } catch (e) { hint("Не удалось: " + e.message); }
  };
  $("edIconBtn").onclick = async () => {
    const [f] = await pickFiles();
    if (!f) return;
    $("edErr").textContent = "Загружаю иконку…";
    try {
      ed.icon = await uploadImage(f, "avatar");
      paintIco($("edIcon"), { icon: ed.icon, name: $("edName").value });
      $("edErr").textContent = "";
    } catch (e) { $("edErr").textContent = e.message; }
  };
  $("edIconDel").onclick = () => { ed.icon = ""; paintIco($("edIcon"), { name: $("edName").value }); };
  $("edUnpin").onclick = () => { ed.x = null; ed.y = null; updPos(); };
  $("edPlace").onclick = async () => {
    const id = await save();
    if (!id) return;
    hide("edModal"); placing = id;
    hint("Нажми на карту, куда поставить точку.");
  };
  $("edSave").onclick = async () => { if (await save()) hide("edModal"); };
  $("edDel").onclick = async () => {
    if (!confirm("Удалить локацию «" + $("edName").value + "»?")) return;
    try { await deleteDoc(doc(db, "locations", ed.id)); await load(); hide("edModal"); }
    catch (e) { $("edErr").textContent = "Не удалось удалить: " + e.message; }
  };
}

// ---------- Старт ----------
const m = await getDoc(doc(db, "world", "map"));
showMap(m.exists() ? m.data().image : "");
await load();
  
