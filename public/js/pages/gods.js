// Список богов (gods.html): на широком экране сетка карточек, на телефоне список.
// Версии (заражение, Слияние…) берутся из реестра через versions/engine.js.
import { userReady } from "../core/header.js";
import { db } from "../core/firebase.js";
import { collection, query, where, getDocs, doc, getDoc } from "../core/sdk/firestore.js";
import { $, el, sleep } from "../lib/dom.js";
import {
  hasVersion, versionsOf, dataOf, versionOf, createVersionSwitch, setThemeClass, decorRow, swapView, forcedOf
} from "../versions/engine.js";
import { hasHuman, humanOf } from "../lib/human.js";
import { setWorld, savedWorld, saveWorld } from "../lib/world-scene.js";
// ❄ зимой карточки ледяные и со снегом (выключатель — js/core/season.js); модуль грузится только зимой
const winter = document.documentElement.classList.contains("winter") ? await import("../effects/winter-cards.js") : null;

const list = $("list");
let gods = [];
let showArchive = false;

const wide = window.matchMedia("(min-width: 800px)");
let world = "gods";        // "gods" | "human"
let switching = false;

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
  if (winter) winter.winterize(row, g.id, "row");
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
  if (winter) winter.winterize(card, g.id, "card");
  return card;
}

// ═══ Людские обличия: без переключателя версий и украшений ═══
const humanHref = (g) => "god.html?id=" + g.id + "&w=human";

function makeHumanRow(g) {
  const h = humanOf(g);
  const row = el("div", "god human" + (pins.has(g.id) ? " pinned" : ""));
  const link = el("a", "god-main");
  link.href = humanHref(g);
  let ava;
  if (h.avatar) { ava = document.createElement("img"); ava.src = h.avatar; }
  else { ava = document.createElement("div"); ava.textContent = (h.name || "?")[0]; }
  ava.className = "avatar";
  const text = document.createElement("div");
  text.append(...textBlock(h));
  link.append(ava, text);
  row.append(link, pinButton(g));
  if (winter) winter.winterize(row, g.id + ":human", "row");
  return row;
}

function makeHumanCard(g) {
  const h = humanOf(g);
  const card = el("div", "god-card human" + (pins.has(g.id) ? " pinned" : ""));
  const pic = el("div", "gc-pic");
  const src = coverOf(h);
  if (src) {
    const img = document.createElement("img");
    img.src = src; img.alt = ""; img.loading = "lazy";
    pic.append(img);
  } else {
    pic.append(el("div", "gc-ph", (h.name || "?")[0]));
  }
  const info = el("div", "gc-info");
  const link = el("a", "god-main gc-text");
  link.href = humanHref(g);
  link.append(...textBlock(h));
  info.append(link);
  card.append(pic, info, pinButton(g));
  if (winter) winter.winterize(card, g.id + ":human", "card");
  return card;
}

function render(filter = "", enter = "") {
  list.innerHTML = "";
  list.className = wide.matches ? "god-grid" : "god-list";
  const human = world === "human";
  const q = filter.trim().toLowerCase();
  const shown = gods
    .filter((g) => {
      if (human && !hasHuman(g)) return false;          // нет людского обличия — в людском мире не показываем
      if (!q) return true;
      if (human) {
        const h = humanOf(g);
        return [h.name, h.title].some((t) => (t || "").toLowerCase().includes(q));
      }
      // ищем и по обычным имени/титулу, и по именам/титулам всех версий
      const texts = forcedOf(g, g.id) ? [] : [g.name, g.title];   // у forced-персонажа обычное имя в поиске не светим
      for (const id of versionsOf(g)) { const d = dataOf(g, id); texts.push(d.name, d.title); }
      return texts.some((t) => (t || "").toLowerCase().includes(q));
    })
    // закреплённые сверху, дальше по алфавиту
    .sort((a, b) => (pins.has(b.id) - pins.has(a.id)) ||
      (human ? humanOf(a).name.localeCompare(humanOf(b).name) : a.name.localeCompare(b.name)));
  if (shown.length === 0) {
    list.className = "god-list";
    list.textContent = human ? "В людском мире пока никого."
      : showArchive ? "В архиве пусто." : "Никого не нашлось.";
    return;
  }
  shown.forEach((g, i) => {
    const node = human ? (wide.matches ? makeHumanCard(g) : makeHumanRow(g))
                       : (wide.matches ? makeCard(g) : makeRow(g));
    if (enter) { node.classList.add("w-in-" + enter); node.style.setProperty("--i", Math.min(i, 14)); }
    list.append(node);
  });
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
  if (me.isGuest) showGuestRequest();
}

// Гость: одна заявка (requests/guest_<uid>). Показываем, что с ней, вместо лишней кнопки.
async function showGuestRequest() {
  const note = $("guestNote"), link = $("proposeLink");
  let r = null;
  try {
    const s = await getDoc(doc(db, "requests", "guest_" + me.user.uid));
    if (s.exists()) r = s.data();
  } catch (e) { console.warn("Заявка гостя:", e); }
  if (!r) return;                                   // заявки нет — кнопка «Предложить» как есть
  note.classList.remove("hidden");
  if (r.status === "rejected") {
    link.textContent = "Подать анкету заново";
    note.textContent = "Анкета «" + (r.charName || "") + "» отклонена" +
      (r.adminComment ? ": " + r.adminComment : ".") +
      " Если 5 дней не подавать заново, гостевой аккаунт удалится сам.";
  } else {
    link.classList.add("hidden");
    note.textContent = r.status === "pending"
      ? "Анкета «" + (r.charName || "") + "» на проверке. Админы напишут тебе в Telegram."
      : "Анкета «" + (r.charName || "") + "» принята. Скоро админы сделают аккаунт полноценным.";
  }
}

$("search").oninput = (e) => render(e.target.value);

// ═══ Переключатель миров ═══
const sw = $("worldSwitch");
const paintSwitch = () => {
  sw.classList.toggle("human", world === "human");
  sw.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.w === world)));
  $("pageTitle").textContent = world === "human" ? "Люди" : "Боги";
};

async function switchWorld(w) {
  if (switching || w === world) return;
  switching = true;
  const down = w === "human";
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  sw.classList.toggle("human", down);
  list.classList.add(down ? "w-out-down" : "w-out-up");     // старые карточки уходят
  const bg = setWorld(w, { animate: true });                // небо ↔ земля
  await sleep(still ? 0 : 450);
  world = w; saveWorld(w); paintSwitch();
  list.classList.remove("w-out-down", "w-out-up");
  list.innerHTML = "";
  await sleep(still ? 0 : (down ? 700 : 450));              // новые карточки приходят, когда земля почти на месте
  render($("search").value, still ? "" : down ? "drop" : "rise");
  await bg;
  switching = false;
}
sw.querySelectorAll("button").forEach((b) => { b.onclick = () => switchWorld(b.dataset.w); });

world = savedWorld();
setWorld(world);       // без анимации: просто выставить фон
paintSwitch();
load();