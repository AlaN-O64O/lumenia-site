// Страница персонажа (god.html): собирает модули в этой папке.
//   gallery.js — арты · entries.js — лор и доп. сведения · relations.js — отношения · tabs.js — вкладки · owners.js — «Играет»
//   Версии (заражение, Слияние…) берутся из реестра через versions/engine.js — здесь про конкретные версии ничего нет.
import { userReady } from "../../core/header.js";
import { db } from "../../core/firebase.js";
import { doc, getDoc } from "../../core/sdk/firestore.js";
import { loadFonts } from "../../lib/fonts.js";
import { cleanHtml } from "../../lib/sanitize.js";
import { $, el, sleep } from "../../lib/dom.js";
import {
  hasVersion, versionsOf, versionsFor, versionOf, canEditVersion, parseVer, forcedOf,
  createVersionSwitch, applyPageTheme, mountVersionFx, flash, runAnketaEffects, swapView
} from "../../versions/engine.js";
import { state, vq } from "./state.js";
import { renderGallery } from "./gallery.js";
import { initEntries, LORE, EXTRA } from "./entries.js";
import { initRelations } from "./relations.js";
import { initTabs } from "./tabs.js";
import { showOwners } from "./owners.js";
import { initComments } from "./comments.js";
import { mountTgCopy } from "./tg-copy.js";
import { hasHuman, humanOf, canEditHuman } from "../../lib/human.js";
import { mountWorldScene, goWorld, playWorldArrival } from "../../lib/world-scene.js";

loadFonts();
// Людской мир: земля нужна сразу, ещё до загрузки анкеты, — иначе после перехода мелькнёт пустой фон
if (document.documentElement.classList.contains("world-human")) mountWorldScene();

const id = new URLSearchParams(location.search).get("id");
state.id = id;
try {
  if (id) {
    const snap = await getDoc(doc(db, "characters", id));
    if (snap.exists()) state.c = snap.data();
  }
} catch (e) { /* нет доступа, например архивная анкета */ }
const c = state.c;

const humanMode = !!c && new URLSearchParams(location.search).get("w") === "human" && hasHuman(c);
if (!humanMode) document.documentElement.classList.remove("world-human");

if (!c) {
  $("notFound").classList.remove("hidden");
} else if (humanMode) {
  // ═══ Людское обличие: только арты и анкета, без лора, отношений, доп. сведений и комментариев ═══
  $("page").classList.remove("hidden");
  $("page").classList.add("human-view");
  playWorldArrival($("page"));
  showOwners(c.ownerUids || []);
  const h = humanOf(c);
  document.title = h.name + " — Lumenia";
  $("name").textContent = h.name;
  $("title").textContent = h.title;
  $("quote").textContent = h.quote ? "«" + h.quote + "»" : "";
  $("verSlot").remove();
  renderGallery(h);
  $("anketaView").innerHTML = h.anketa ? cleanHtml(h.anketa) : '<p class="muted">Анкета пока не заполнена.</p>';
  if (c.archived) $("archiveNote").classList.remove("hidden");

  const back = el("a", "btn-link world-link", "☁ Божественный облик");
  back.href = "god.html?id=" + id;
  back.onclick = async (e) => { e.preventDefault(); await goWorld("gods", back.href, { content: document.querySelector("main") }); };
  $("requestBtn").before(back);

  const me = await userReady;
  if (canEditHuman(me, c)) {
    const a = el("a", "btn-link", "Редактировать людское обличие");
    a.href = "edit/human-edit.html?id=" + id;
    $("requestBtn").before(a);
  }
} else {
  $("page").classList.remove("hidden");
  playWorldArrival($("page"));   // вернулись из людского мира — анкета всплывает
  showOwners(c.ownerUids || []);

  // Какую версию открывать. Если у персонажа версия включена навсегда (forced) — она, у всех.
  // Иначе: god.html?id=…&v=<id версии>, а если такой версии нет — обычная.
  const want = parseVer(new URLSearchParams(location.search).get("v"));
  const forced = forcedOf(c, id);
  const startView = forced || (hasVersion(c, want) ? want : "");
  const v0 = versionOf(c, startView);                       // сразу ставим имя нужной версии, чтобы обычное не мелькнуло
  document.title = v0.name + " — Lumenia";
  $("name").textContent = v0.name;
  $("title").textContent = v0.title || "";
  $("quote").textContent = v0.quote ? "«" + v0.quote + "»" : "";
  mountVersionFx(c);                 // фоновые украшения версий (трещины, пламя, осколки)
  applyPageTheme($("page"), startView);   // красим сразу, чтобы не мигало обычным видом

  const me = await userReady;
  state.me = me;
  if (me.isAdmin && (me.isPremium || !forced)) {
    $("editBtn").href = "edit/god-edit.html?id=" + id;
    $("editBtn").classList.remove("hidden");
  }
  if (me.isAdmin) mountTgCopy($("requestBtn"));   // копировать анкету / скачать арты — для дубля в ТГ
  if (!me.isAdmin && me.isMember && (c.ownerUids || []).includes(me.user.uid)) {
    $("requestBtn").href = "edit/anketa-request.html?char=" + id;
    $("requestBtn").classList.remove("hidden");
  }
  // Кнопки «Редактировать / + Создать» для каждой версии, которую этот человек может править
  for (const v of versionsFor(id)) {
    if (!canEditVersion(v, me, c)) continue;
    const a = el("a", "btn-link " + v.editBtnClass, hasVersion(c, v.id) ? v.texts.edit : v.texts.create);
    a.href = "edit/version-edit.html?id=" + id + "&v=" + v.id;
    $("requestBtn").before(a);
  }
    // Людское обличие: вход для всех, если оно есть; создание и правка — админам
  if (hasHuman(c)) {
    const hl = el("a", "btn-link world-link", "🌿 Людское обличие");
    hl.href = "god.html?id=" + id + "&w=human";
    hl.onclick = async (e) => {
      e.preventDefault();
      await goWorld("human", hl.href, {
        content: document.querySelector("main"),
        onHidden: () => applyPageTheme($("page"), "")   // оформление версии гаснет, чтобы не закрывать переход
      });
    };
    $("requestBtn").before(hl);
  }
  if (canEditHuman(me, c)) {
    const he = el("a", "btn-link", hasHuman(c) ? "Редактировать людское обличие" : "+ Людское обличие");
    he.href = "edit/human-edit.html?id=" + id;
    $("requestBtn").before(he);
  }
  if (c.archived) $("archiveNote").classList.remove("hidden");

  // Показывает выбранную версию: титул, цитату, арты, анкету, лор, отношения, доп. сведения
  async function renderVersion(kind) {
    state.view = kind;
    const v = versionOf(c, kind);
    $("name").textContent = v.name;                          // у версии может быть своё имя
    document.title = v.name + " — Lumenia";
    $("title").textContent = v.title || "";
    $("quote").textContent = v.quote ? "«" + v.quote + "»" : "";
    $("requestBtn").href = "edit/anketa-request.html?char=" + id + vq();   // правку предлагаем к той версии, что открыта

    renderGallery(v);

    $("anketaView").innerHTML = v.anketa
      ? cleanHtml(v.anketa)
      : '<p class="muted">Анкета пока не заполнена.</p>';
    runAnketaEffects(id, $("anketaView"));   // эффекты без кнопки (Хаос…)

    try { await initEntries(LORE); }
    catch (e) { $("loreList").textContent = "Не удалось загрузить лор: " + e.message; }
    try { await initEntries(EXTRA); }
    catch (e) { $("extraList").textContent = "Не удалось загрузить доп. сведения: " + e.message; }
    try { await initRelations(); }
    catch (e) { $("relList").textContent = "Не удалось загрузить отношения: " + e.message; }
  }

  await renderVersion(startView);
  initTabs();
  
  initComments().catch((e) => { $("comments").classList.add("hidden"); console.warn("Комментарии:", e); });

  // Переключатель версий: по кнопке на каждую существующую версию
  if (versionsOf(c).length === 0) {
    $("verSlot").remove();
  } else {
    let busy = false;
    const sw = createVersionSwitch({
      c, current: startView, forced,
      onChange: async (k) => {
        if (busy) return;
        busy = true;
        flash(k || state.view);                                   // вспышка цвета той версии, которую включают или выключают
        const parts = [$("gallery"), $("name"), $("title"), $("quote"), $("pager")];
        await swapView(parts, state.view, k, async () => {
          applyPageTheme($("page"), k);
          await renderVersion(k);
        });
        const u = new URL(location.href);                         // ссылку можно отправить другу
        if (k) u.searchParams.set("v", k); else u.searchParams.delete("v");
        history.replaceState(null, "", u);
        busy = false;
      }
    });
    $("verSlot").replaceWith(sw);
  }
}
