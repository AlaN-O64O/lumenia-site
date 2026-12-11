import { auth, db } from "./firebase.js";
import { signInWithEmailAndPassword, onAuthStateChanged } from "./sdk/auth.js";
import { doc, getDoc, collection, query, where, orderBy, limit, getDocs, onSnapshot } from "./sdk/firestore.js";
import { addRoleBadge, fillAvatar } from "../lib/dom.js";
import "./social-link.js";

const $ = (id) => document.getElementById(id);

// Страницы могут дождаться, кто вошёл: const me = await userReady;
// me = { user, nick, role, isAdmin, isPremium, isGuest, isMember, avatar, bio }
//   role: "guest" | "player" | "admin" | "admin_premium"
//   isGuest   — гостевой аккаунт (сам вступил через join.html): может только подать одну анкету и сменить свой ТГ.
//               Игроком его делает админ кнопкой в админ-панели.
//   isMember  — вошёл и не гость (участник, админ или Premium)
//   isAdmin   — админ ИЛИ админ-премиум (может всё, что обычный админ)
//   isPremium — только админ-премиум (создаёт и правит версии персонажей: заражение, Слияние и т.д.)
export const ROLE_LABEL = { guest: "Гость", player: "Участник", admin: "Админ", admin_premium: "Админ Premium" };
export const isAdminRole = (r) => r === "admin" || r === "admin_premium";
let resolveReady;
export const userReady = new Promise((r) => (resolveReady = r));

// Шапка (кнопки скрыты, пока не ясно, вошёл ли человек)
document.getElementById("site-header").innerHTML = `
  <a class="logo" href="index.html">Lumenia</a>
  <nav>
    <a href="index.html">Главная</a>
    <a href="story.html">Сюжет</a>
    <a href="world.html">Мир</a>
    <a href="gods.html">Боги</a>
  </nav>
  <div class="account">
    <button id="openLogin" class="hidden">Войти</button>
    <button id="themeBtn" class="theme-btn" type="button" title="День / ночь" aria-label="Переключить тему">
      <svg class="i-sun" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>
      </svg>
      <svg class="i-moon" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.6 8.6 0 1 0 11.1 11.1z"/>
      </svg>
    </button>
    <a id="bell" class="bell hidden" href="inbox.html" title="Входящие">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/>
        <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
      </svg>
      <span id="bellDot" class="bell-dot hidden"></span>
    </a>
    <a id="avatarLink" class="hdr-avatar hidden" href="profile.html" title="Профиль"></a>
  </div>
`;

// Окно входа
document.body.insertAdjacentHTML("beforeend", `
  <div id="loginModal" class="modal hidden">
    <div class="modal-box">
      <h2>Вход</h2>
      <input id="nick" placeholder="Логин" autocomplete="username">
      <input id="pass" type="password" placeholder="Пароль" autocomplete="current-password">
      <button id="loginBtn">Войти</button>
      <div id="error"></div>
      <p class="muted join-hint">Нет аккаунта? <a href="join.html">Вступить в ролевую</a></p>
      <button id="closeLogin" class="ghost">Закрыть</button>
    </div>
  </div>
`);

// Показывает число непрочитанных на колокольчике (0 = скрыть)
function setBell(n) {
  const dot = $("bellDot");
  dot.textContent = n > 9 ? "9+" : String(n);
  dot.classList.toggle("hidden", n === 0);
  $("bell").classList.toggle("has-new", n > 0);
  try { localStorage.setItem("lumenia_bell", String(n)); } catch (e) {}
}

function drawAvatar(nick, avatar, role) {
  const link = $("avatarLink");
  link.textContent = "";
  link.classList.remove("has-role");
  fillAvatar(link, avatar, nick);
  addRoleBadge(link, role);
  link.title = role === "guest" ? "Профиль (гость)" : "Профиль";
  link.classList.remove("hidden");
  $("bell").classList.remove("hidden");
  $("openLogin").classList.add("hidden");
}

// Сразу показываем запомненное, пока Firebase проверяет вход
try {
  const cached = JSON.parse(localStorage.getItem("lumenia_hdr") || "null");
  if (cached) {
    drawAvatar(cached.nick, cached.avatar, cached.role);
    const c = Number(localStorage.getItem("lumenia_bell") || 0);
    if (c > 0) setBell(c);
  }
} catch (e) { /* ничего страшного */ }

$("themeBtn").onclick = () => window.lumeniaTheme && window.lumeniaTheme.toggle();   // день / ночь (theme.js)
$("openLogin").onclick = () => $("loginModal").classList.remove("hidden");
$("closeLogin").onclick = () => $("loginModal").classList.add("hidden");

async function login() {
  $("error").textContent = "";
  const email = $("nick").value.trim().toLowerCase() + "@lumenia.local";
  try {
    await signInWithEmailAndPassword(auth, email, $("pass").value);
    $("loginModal").classList.add("hidden");
    $("pass").value = "";
  } catch (e) {
    $("error").textContent = "Неверный логин или пароль";
  }
}
$("loginBtn").onclick = login;
$("pass").onkeydown = (e) => { if (e.key === "Enter") login(); };

// Следим за непрочитанными сообщениями в реальном времени
function watchBell(uid) {
  const col = collection(db, "users", uid, "inbox");
  const q = query(col, where("read", "==", false), limit(20));
  onSnapshot(
    q,
    (s) => setBell(s.size),
    async (err) => {
      console.warn("Колокольчик (слежение):", err);
      // запасной способ: тот же запрос, что работает во «Входящих»
      try {
        const s = await getDocs(query(col, orderBy("createdAt", "desc"), limit(20)));
        setBell(s.docs.filter((d) => d.data().read === false).length);
      } catch (e) {
        console.warn("Колокольчик (запасной способ):", e);
      }
    }
  );
}

// Страница вступления (join.js) сама создаёт аккаунт и сама переходит дальше:
// пока она пишет документы в базу, перезагружать страницу нельзя.
let holdReload = false;
export function holdReloadOnLogin() { holdReload = true; }

// Кто сейчас вошёл
let firstCall = true;
onAuthStateChanged(auth, async (user) => {
  let info = { user: null, nick: null, role: null, isAdmin: false, isPremium: false, isGuest: false, isMember: false, avatar: "", bio: "" };
  if (user) {
    const snap = await getDoc(doc(db, "users", user.uid));
    const d = snap.exists() ? snap.data() : {};
    info = {
      user,
      nick: d.nick || "Аккаунт",
      role: d.role || "player",
      isAdmin: isAdminRole(d.role),
      isPremium: d.role === "admin_premium",
      isGuest: d.role === "guest",
      isMember: snap.exists() && d.role !== "guest",
      avatar: d.avatar || "",
      bio: d.bio || ""
    };
  }

  if (user) {
    drawAvatar(info.nick, info.avatar, info.role);
    try {
      localStorage.setItem("lumenia_hdr", JSON.stringify({ nick: info.nick, avatar: info.avatar, role: info.role }));
    } catch (e) {}
    watchBell(user.uid);
  } else {
    $("avatarLink").classList.add("hidden");
    $("bell").classList.add("hidden");
    $("openLogin").classList.remove("hidden");
    try {
      localStorage.removeItem("lumenia_hdr");
      localStorage.removeItem("lumenia_bell");
    } catch (e) {}
  }

  if (firstCall) {
    firstCall = false;
    resolveReady(info);      // первая загрузка страницы
  } else if (!holdReload) {
    location.reload();       // вошли или вышли: обновляем страницу
  }
});