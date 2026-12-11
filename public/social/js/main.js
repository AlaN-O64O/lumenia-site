// Точка входа соцсети. Порядок: кто вошёл → персонажи → текущий персонаж → каркас страницы.
import { $, el } from "../../js/lib/dom.js";
import { userReady } from "./auth.js";
import { loadCharacters, allCharacters } from "./characters.js";
import { loadProfiles, onProfilesChange } from "./profiles.js";
import { ctx, mineChars, currentChar, initCurrent, getCurrentId, setCurrent, onCurrentChange } from "./state.js";
import { registerView, startRouter, navigate, rerender, onRoute } from "./router.js";
import { createSidebar } from "./ui/sidebar.js";
import { avatarEl } from "./ui/avatar.js";
import { renderFeed } from "./views/feed.js";
import { renderChats } from "./views/chats.js";
import { renderProfile } from "./views/profile.js";
import { renderNotifs, renderPost } from "./views/notifs.js";
import { watchUnread } from "./notifs.js";
import { startPresence } from "./presence.js";
import { loadAliases } from "./aliases.js";

const gateEl = $("soc-gate");
const appEl = $("soc-app");

function showGate(title, text, link) {
  gateEl.textContent = "";
  gateEl.append(el("h2", "", title));
  if (text) gateEl.append(el("p", "", text));
  if (link) {
    const a = el("a", "", link.text);
    a.href = link.href;
    gateEl.append(a);
  }
  gateEl.classList.remove("hidden");
  appEl.classList.add("hidden");
}

function buildApp() {
  registerView("feed", renderFeed);
  registerView("chats", renderChats);
  registerView("profile", renderProfile);
  registerView("notifs", renderNotifs);
  registerView("post", renderPost);

  // Колокольчик в шапке со счётчиком непрочитанного
  const bell = el("button", "soc-iconbtn");
  bell.type = "button";
  bell.title = "Уведомления";
  bell.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';
  const badge = el("span", "soc-badge hidden");
  bell.append(badge);
  bell.onclick = () => navigate("notifs");
  $("soc-tools").append(bell);
  const baseTitle = document.title;
  watchUnread((n) => {
    document.title = (n ? "(" + n + ") " : "") + baseTitle; badge.textContent = n > 99 ? "99+" : String(n); badge.classList.toggle("hidden", !n); });

  const side = $("soc-side");
  const back = $("soc-back");
  const closeDrawer = () => { side.classList.remove("open"); back.classList.remove("show"); };

  const sidebar = createSidebar(side, {
    getMine: mineChars,
    getAll: allCharacters,
    getCurrentId,
    onPickMine: (id) => { setCurrent(id); closeDrawer(); },
    onPickOther: (id) => { navigate("profile", { char: id }); closeDrawer(); }
  });

  $("soc-burger").onclick = () => { side.classList.toggle("open"); back.classList.toggle("show"); };
  back.onclick = closeDrawer;
  $("soc-nav").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-view]");
    if (b) navigate(b.dataset.view);
  });

  // Подсветка раздела; профиль чужого персонажа не подсвечивает кнопку «Профиль»
  onRoute((view, params) => {
    document.querySelectorAll("#soc-nav button").forEach((b) => {
      const own = view !== "profile" || !params.char || params.char === getCurrentId();
      b.classList.toggle("active", b.dataset.view === view && own);
    });
  });

  // Кнопка «Профиль» показывает аватарку текущего персонажа
  const drawNavAva = () => { const t = $("soc-nav-ava"); t.textContent = ""; t.append(avatarEl(currentChar())); };
  drawNavAva();

  onCurrentChange(() => { sidebar.refresh(); drawNavAva(); rerender(); });
  // Сменили аватарку или описание в профиле: обновляем меню, значок и страницу
  onProfilesChange(() => { sidebar.refresh(); drawNavAva(); rerender(); });
  startRouter($("soc-view"));
}

(async function start() {
  const me = await userReady;
  if (!me.user) {
    return showGate("Нужно войти", "Соцсеть открыта только участникам. Войди на основном сайте и возвращайся сюда.",
      { text: "Перейти на сайт", href: "../index.html" });
  }
  if (me.isGuest) {
    return showGate("Пока закрыто", "Цвитор откроется, когда админы примут твою анкету и сделают аккаунт полноценным.",
      { text: "На главную", href: "../index.html" });
  }
  if (!me.isMember) {
    return showGate("Нет доступа", "Для этого аккаунта не найден профиль участника. Напиши администратору.",
      { text: "На главную", href: "../index.html" });
  }
  ctx.me = me;
  try {
    await loadCharacters();
  } catch (e) {
    console.error(e);
    return showGate("Не удалось загрузить персонажей", "Обнови страницу чуть позже.", null);
  }
  // Свои аватарки и описания из соцсети (если не вышло, например правила ещё не опубликованы, живём без них)
  try { await loadProfiles(); } catch (e) { console.warn("Профили соцсети не загрузились:", e); }
  try { await loadAliases(me.uid); } catch (e) { console.warn("Имена в чатах не загрузились:", e); }
  startPresence(me.uid);
  initCurrent(mineChars());
  buildApp();
  gateEl.classList.add("hidden");
  appEl.classList.remove("hidden");
})();
