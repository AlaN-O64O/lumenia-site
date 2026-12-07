// Список богов (gods.html): на широком экране сетка карточек, на телефоне список.
// Версии (заражение, Слияние…) берутся из реестра через versions/engine.js.
import { userReady } from "../core/header.js";
import { db } from "../core/firebase.js";
import { collection, query, where, getDocs } from "../core/sdk/firestore.js";
import { $, el, sleep } from "../lib/dom.js";
import {
  hasVersion, versionsOf, dataOf, versionOf, createVersionSwitch, setThemeClass, decorRow, swapView, forcedOf
} from "../versions/engine.js";

const list = $("list");
let gods = [];
let showArchive = false;

const wide = window.matchMedia("(min-width: 800px)");

// Какая версия сейчас показана у каждого бога. Помним, чтобы не терять при перерисовке.
const shownVersion = {};   // id бога -> "" | id версии
const startKey = (g) => {
  const f = forcedOf(g, g.id);
  if (f) return f;                           // у этого персонажа версия включена навсегда
  const k = shownVersion[g.id] || "";
  return k && hasVersion(g, k) ? k : "";   // если версии уже нет — обычная
};

// ═══ Закреп «для себя»: хранится только в этом браузере (localStorage), другим не виден ═══
let pinKey = "lumenia_pins_guest";
const loadPins = () => {
  try { return new Set(JSON.parse(localStorage.getItem(pinKey) || "[]")); } catch (e) { return new Set(); }
};
let pins = new Set();
const savePins = () => { try { localStorage.setItem(pinKey, JSON.stringify([...pins])); } catch (e) {} };

const PIN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l-1 6 3 3v2h-4.2v6l-.8 1-.8-1v-6H7v-2l3-3-1-6z"/></svg>';
function pinButton(g) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "pin-btn" + (pins.has(g.id) ? " on" : "");
  b.innerHTML = PIN_SVG;
  b.title = pins.has(g.id) ? "Открепить" : "Закрепить сверху (только для тебя)";
  b.setAttribute("aria-pressed", String(pins.has(g.id)));
  b.onclick = (e) => {
    e.preventDefault(); e.stopPropagation();
    if (pins.has(g.id)) pins.delete(g.id); else pins.add(g.id);
    savePins();
    render($("search").value);
  };
  return b;
}

// Какая картинка идёт на карточку: первый арт версии, а если артов нет — аватарка
const coverOf = (v) => (v.arts || "").split(/\s+/).filter(Boolean)[0] || v.avatar || "";
const godHref = (g, k) => "god.html?id=" + g.id + (k ? "&v=" + k : "");

// Имя, титул и цитата — одинаково в строке и в карточке
function textBlock(v) {
  return [
    el("div", "god-name", v.name),
    el("div", "god-title", v.title || ""),
    el("div", "god-quote", v.quote ? "«" + v.quote + "»" : "")
  ];
}

function makeRow(g) {
  const row = el("div", "god" + (showArchive ? " archived" : "") + (pins.has(g.id) ? " pinned" : ""));
  row.insertAdjacentHTML("afterbegin", decorRow);   // украшения версий (у заражённой — трещины)

  const link = el("a", "god-main");

  const paint = (k) => {
    const v = versionOf(g, k);
    link.href = godHref(g, k);
    link.textContent = "";

    let ava;
    if (v.avatar) {
      ava = document.createElement("img");
      ava.src = v.avatar;
    } else {
      ava = document.createElement("div");
      ava.textContent = (v.name || "?")[0];
    }
    ava.className = "avatar";

    const text = document.createElement("div");
    text.append(...textBlock(v));
    link.append(ava, text);
  };
  const on0 = startKey(g);
  setThemeClass(row, on0);
  paint(on0);
  row.append(link, pinButton(g));

  const sw = createVersionSwitch({
    c: g, current: on0, forced: forcedOf(g, g.id),
    onChange: async (k) => {
      const prev = shownVersion[g.id] || "";
      shownVersion[g.id] = k;
      await swapView([link], prev, k, async () => {
        setThemeClass(row, k);
        paint(k);
      });
    }
  });
  if (sw) row.append(sw);
  return row;
}

function makeCard(g) {
  const card = el("div", "god-card" + (showArchive ? " archived" : "") + (pins.has(g.id) ? " pinned" : ""));
  card.insertAdjacentHTML("afterbegin", decorRow);

  const pic = el("div", "gc-pic");
  const info = el("div", "gc-info");
  const link = el("a", "god-main gc-text");
  info.append(link);

  const paint = (k) => {
    const v = versionOf(g, k);
    link.href = godHref(g, k);

    pic.textContent = "";
    const src = coverOf(v);
    if (src) {
      const img = document.createElement("img");
      img.src = src; img.alt = ""; img.loading = "lazy";
      pic.append(img);
    } else {
      pic.append(el("div", "gc-ph", (v.name || "?")[0]));
    }

    link.textContent = "";
    link.append(...textBlock(v));
  };
  const on0 = startKey(g);
  setThemeClass(card, on0);
  paint(on0);

  const sw = createVersionSwitch({
    c: g, current: on0, forced: forcedOf(g, g.id),
    onChange: async (k) => {
      const prev = shownVersion[g.id] || "";
      shownVersion[g.id] = k;
      await swapView([pic, link], prev, k, async () => {
        setThemeClass(card, k);
        paint(k);
      });
    }
  });
  if (sw) info.append(sw);

  card.append(pic, info, pinButton(g));
  return card;
}

function render(filter = "") {
  list.innerHTML = "";
  list.className = wide.matches ? "god-grid" : "god-list";
  const q = filter.trim().toLowerCase();
  const shown = gods
    .filter((g) => {
      if (!q) return true;
      // ищем и по обычным имени/титулу, и по именам/титулам всех версий
      const texts = forcedOf(g, g.id) ? [] : [g.name, g.title];   // у forced-персонажа обычное имя в поиске не светим
      for (const id of versionsOf(g)) { const d = dataOf(g, id); texts.push(d.name, d.title); }
      return texts.some((t) => (t || "").toLowerCase().includes(q));
    })
    // закреплённые сверху, дальше по алфавиту
    .sort((a, b) => (pins.has(b.id) - pins.has(a.id)) || a.name.localeCompare(b.name));
  if (shown.length === 0) {
    list.className = "god-list";
    list.textContent = showArchive ? "В архиве пусто." : "Никого не нашлось.";
    return;
  }
  for (const g of shown) list.append(wide.matches ? makeCard(g) : makeRow(g));
}
wide.addEventListener("change", () => render($("search").value));

async function load() {
  const snap = await getDocs(query(collection(db, "characters"), where("archived", "==", showArchive)));
  gods = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
                  .sort((a, b) => a.name.localeCompare(b.name));
  render($("search").value);
}

const me = await userReady;
pinKey = "lumenia_pins_" + (me.user ? me.user.uid : "guest");
pins = loadPins();
if (me.isAdmin) {
  $("adminBar").classList.remove("hidden");
  $("archiveToggle").onclick = () => {
    showArchive = !showArchive;
    $("archiveToggle").textContent = showArchive ? "Показать активных" : "Показать архив";
    load();
  };
} else if (me.user) {
  $("memberBar").classList.remove("hidden");
}

$("search").oninput = (e) => render(e.target.value);
load();
