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
  hasVersion, versionsOf, versionsFor, versionOf, canEditVersion, parseVer,
  createVersionSwitch, applyPageTheme, mountVersionFx, flash, runAnketaEffects
} from "../../versions/engine.js";
import { state, vq } from "./state.js";
import { renderGallery } from "./gallery.js";
import { initEntries, LORE, EXTRA } from "./entries.js";
import { initRelations } from "./relations.js";
import { initTabs } from "./tabs.js";
import { showOwners } from "./owners.js";
import { initComments } from "./comments.js";

loadFonts();

const id = new URLSearchParams(location.search).get("id");
state.id = id;
try {
  if (id) {
    const snap = await getDoc(doc(db, "characters", id));
    if (snap.exists()) state.c = snap.data();
  }
} catch (e) { /* нет доступа, например архивная анкета */ }
const c = state.c;

if (!c) {
  $("notFound").classList.remove("hidden");
} else {
  $("page").classList.remove("hidden");
  document.title = c.name + " — Lumenia";
  $("name").textContent = c.name;
  $("title").textContent = c.title || "";
  $("quote").textContent = c.quote ? "«" + c.quote + "»" : "";
  showOwners(c.ownerUids || []);

  // Какую версию открывать: god.html?id=…&v=<id версии>. Если такой версии у бога нет — обычную.
  const want = parseVer(new URLSearchParams(location.search).get("v"));
  const startView = hasVersion(c, want) ? want : "";
  mountVersionFx(c);                 // фоновые украшения версий (трещины, пламя)
  applyPageTheme($("page"), startView);   // красим сразу, чтобы не мигало обычным видом

  const me = await userReady;
  state.me = me;
  if (me.isAdmin) {
    $("editBtn").href = "edit/god-edit.html?id=" + id;
    $("editBtn").classList.remove("hidden");
  }
  if (!me.isAdmin && me.user && (c.ownerUids || []).includes(me.user.uid)) {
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
      c, current: startView,
      onChange: async (k) => {
        if (busy) return;
        busy = true;
        flash(k || state.view);                                   // вспышка цвета той версии, которую включают или выключают
        const parts = [$("gallery"), $("name"), $("title"), $("quote"), $("pager")];
        parts.forEach((p) => p.classList.add("swap", "out"));     // содержимое растворяется…
        await sleep(220);
        applyPageTheme($("page"), k);                             // …включаются цвета…
        await renderVersion(k);                                   // …подставляется другая версия…
        parts.forEach((p) => p.classList.remove("out"));          // …и проявляется
        const u = new URL(location.href);                         // ссылку можно отправить другу
        if (k) u.searchParams.set("v", k); else u.searchParams.delete("v");
        history.replaceState(null, "", u);
        busy = false;
      }
    });
    $("verSlot").replaceWith(sw);
  }
}
