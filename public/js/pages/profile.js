// Страница profile.html
import { userReady, ROLE_LABEL } from "../core/header.js";
import { db, auth } from "../core/firebase.js";
import { signOut, EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "../core/sdk/auth.js";
import { doc, getDoc, updateDoc, writeBatch, collection, query, where, getDocs } from "../core/sdk/firestore.js";
import { pickFiles, uploadImage } from "../lib/cloudinary.js";
import { $, addRoleBadge, fillAvatar } from "../lib/dom.js";
import { cleanTelegram, TG_OK } from "../lib/telegram.js";

const viewId = new URLSearchParams(location.search).get("id");
const me = await userReady;

function showMsg(text) {
  $("msg").textContent = text;
  $("msg").classList.remove("hidden");
}

function drawAvatar(avatar, nick, role) {
  const box = $("ava");
  box.textContent = "";
  box.classList.remove("has-role");
  fillAvatar(box, avatar, nick);
  addRoleBadge(box, role);
}


// Синяя кнопка Telegram
function showTelegram(tg) {
  if (!tg || !TG_OK.test(tg)) return;
  const a = $("tgLink");
  a.href = "https://t.me/" + tg;
  a.innerHTML =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<line x1="22" y1="2" x2="11" y2="13"></line>' +
    '<polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>';
  a.append("@" + tg);
  a.classList.remove("hidden");
}

// Персонажи этого аккаунта
async function showCharacters(uid, title, emptyText) {
  $("charsTitle").textContent = title;
  $("chars").classList.remove("hidden");
  const list = $("charsList");
  list.textContent = "Загружаю…";
  try {
    // правила: не-админ может читать только неархивных, запрос должен это говорить
    const conds = [where("ownerUids", "array-contains", uid)];
    if (!me.isAdmin) conds.push(where("archived", "==", false));
    const snap = await getDocs(query(collection(db, "characters"), ...conds));
    const items = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) =>
        (a.archived ? 1 : 0) - (b.archived ? 1 : 0) ||
        (a.name || "").localeCompare(b.name || "")
      );

    list.textContent = "";
    if (items.length === 0) {
      list.textContent = emptyText;
      list.classList.add("muted");
      return;
    }
    list.classList.remove("muted");

    for (const g of items) {
      const row = document.createElement("a");
      row.className = "god" + (g.archived ? " archived" : "");
      row.href = "god.html?id=" + g.id;

      let ava;
      if (g.avatar) {
        ava = document.createElement("img");
        ava.src = g.avatar;
        ava.alt = "";
      } else {
        ava = document.createElement("div");
        ava.textContent = (g.name || "?")[0];
      }
      ava.className = "avatar";

      const text = document.createElement("div");
      const name = document.createElement("div");
      name.className = "god-name";
      name.textContent = g.name || "Без имени";
      const sub = document.createElement("div");
      sub.className = "god-title";
      sub.textContent = [g.title, g.archived ? "в архиве" : ""].filter(Boolean).join(" · ");
      text.append(name, sub);

      row.append(ava, text);
      list.append(row);
    }
  } catch (e) {
    list.textContent = "Не удалось загрузить персонажей.";
  }
}

// Список всех участников (видят все вошедшие, не только админы)
async function showMembers() {
  const box = $("membersList");
  $("members").classList.remove("hidden");
  box.textContent = "Загружаю…";
  try {
    const snap = await getDocs(collection(db, "users"));
    const rank = (r) => (r === "admin_premium" ? 0 : r === "admin" ? 1 : 2);
    const users = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .filter((u) => u.role !== "guest")          // гости — не участники, их видно только в админ-панели
      .sort((a, b) => rank(a.role) - rank(b.role) || (a.nick || "").localeCompare(b.nick || ""));
    $("membersTitle").textContent = "Участники (" + users.length + ")";
    box.textContent = "";
    for (const u of users) {
      const row = document.createElement("a");
      row.className = "user-row" + (u.id === me.user.uid ? " me" : "");
      row.href = u.id === me.user.uid ? "profile.html" : "profile.html?id=" + u.id;

      const ava = document.createElement("div");
      ava.className = "hdr-avatar";
      fillAvatar(ava, u.avatar, u.nick);

      addRoleBadge(ava, u.role);

      const main = document.createElement("div");
      main.className = "u-main";
      const nick = document.createElement("div");
      nick.className = "u-nick"; nick.textContent = u.nick || "—";
      main.append(nick);

      const role = document.createElement("div");
      role.className = "u-role";
      role.textContent = ROLE_LABEL[u.role] || "Участник";

      row.append(ava, main, role);
      box.append(row);
    }
  } catch (e) {
    box.textContent = "Не удалось загрузить участников.";
  }
}

if (!me.user) {
  showMsg("Войди в аккаунт, чтобы открыть профиль.");

} else if (viewId && viewId !== me.user.uid) {
  // ----- Чужой профиль (только чтение) -----
  let d = null;
  try {
    const snap = await getDoc(doc(db, "users", viewId));
    if (snap.exists()) d = snap.data();
  } catch (e) { /* нет доступа */ }

  if (!d) {
    showMsg("Профиль не найден.");
  } else {
    $("profile").classList.remove("hidden");
    document.title = d.nick + " — Lumenia";
    drawAvatar(d.avatar, d.nick, d.role);
    $("nickTitle").textContent = d.nick;
    $("roleLabel").textContent = ROLE_LABEL[d.role] || "Участник";
    if (d.createdAt) {
      $("sinceLabel").textContent = "На сайте с " + d.createdAt.toDate().toLocaleDateString("ru-RU");
    }
    showTelegram(d.telegram);
    $("bioText").textContent = d.bio || "Описание не заполнено.";
    $("otherBio").classList.remove("hidden");
    $("backLink").onclick = (e) => { e.preventDefault(); history.back(); };
    showCharacters(viewId, "Персонажи участника", "У участника пока нет персонажей.");
  }

} else {
  // ----- Свой профиль -----
  let od = {};
  try {
    const s = await getDoc(doc(db, "users", me.user.uid));
    if (s.exists()) od = s.data();
  } catch (e) { /* не страшно */ }

  $("profile").classList.remove("hidden");
  $("ownEdit").classList.remove("hidden");
  // Гость: ник и аватарка откроются, когда админ сделает аккаунт полноценным. Менять можно только Telegram.
  if (me.isGuest) {
    $("nickInput").disabled = true;
    $("bio").disabled = true;
    $("guestNote").classList.remove("hidden");
  } else {
    $("uploadAva").classList.remove("hidden");
  }
  $("nickTitle").textContent = me.nick;
  $("roleLabel").textContent = ROLE_LABEL[me.role] || "Участник";
  $("ownView").classList.remove("hidden");
  $("ownBioText").textContent = me.bio || "Описание не заполнено.";
  showTelegram(od.telegram);
  if (od.createdAt) $("sinceLabel").textContent = "На сайте с " + od.createdAt.toDate().toLocaleDateString("ru-RU");
  $("settingsBtn").onclick = () => {
    const open = $("settings").classList.toggle("hidden") === false;
    $("security").classList.toggle("hidden", !open);
    $("settingsBtn").textContent = open ? "Закрыть настройки" : "Изменить профиль и пароль";
    if (open) $("settings").scrollIntoView({ behavior: "smooth", block: "start" });
  };
  if (!me.isGuest) showMembers();   // список участников гостю не виден (правила базы)
  $("nickInput").value = me.nick;
  $("tgInput").value = od.telegram || "";
  $("bio").value = me.bio;
  if (me.isAdmin) $("adminLink").classList.remove("hidden");

  let avatar = me.avatar;
  drawAvatar(avatar, me.nick, me.role);
  showCharacters(me.user.uid, "Мои персонажи", "Пока нет персонажей.");

  $("uploadAva").onclick = async () => {
    const [file] = await pickFiles(false);
    if (!file) return;
    $("status").textContent = "Загружаю…";
    try {
      avatar = await uploadImage(file, "avatar");
      drawAvatar(avatar, me.nick, me.role);
      $("status").textContent = "Аватарка загружена. Нажми «Сохранить».";
    } catch (e) {
      $("status").textContent = "Ошибка загрузки: " + e.message;
    }
  };

  $("saveBtn").onclick = async () => {
    const st = $("status");
    st.textContent = "";
    const nick = $("nickInput").value.trim();
    const tg = cleanTelegram($("tgInput").value);
    const bio = $("bio").value.trim();

    if (me.isGuest) {                       // гость меняет только Telegram, и он обязателен
      if (!TG_OK.test(tg)) { st.textContent = "Telegram обязателен: 5–32 символа, латиница, цифры и подчёркивание."; return; }
      $("saveBtn").disabled = true;
      try {
        await updateDoc(doc(db, "users", me.user.uid), { telegram: tg });
        showTelegram(tg);
        $("tgInput").value = tg;
        st.textContent = "Сохранено ✓";
      } catch (e) {
        st.textContent = "Не удалось сохранить: " + e.message;
      }
      $("saveBtn").disabled = false;
      return;
    }

    if (!/^[\p{L}\p{N} ._-]{2,24}$/u.test(nick)) {
      st.textContent = "Имя: 2–24 символа, только буквы, цифры, пробел, точка, дефис и подчёркивание.";
      return;
    }
    if (tg && !TG_OK.test(tg)) {
      st.textContent = "Telegram: 5–32 символа, латиница, цифры и подчёркивание.";
      return;
    }

    $("saveBtn").disabled = true;
    try {
      if (nick.toLowerCase() !== me.nick.toLowerCase()) {
        const all = await getDocs(collection(db, "users"));
        if (all.docs.some((d) => d.id !== me.user.uid &&
            (d.data().nick || "").toLowerCase() === nick.toLowerCase())) {
          st.textContent = "Имя «" + nick + "» уже занято.";
          $("saveBtn").disabled = false;
          return;
        }
      }
      const batch = writeBatch(db);
      batch.update(doc(db, "users", me.user.uid), { nick, avatar, bio, telegram: tg });
      batch.update(doc(db, "profiles", me.user.uid), { nick, avatar });
      await batch.commit();

      me.nick = nick;
      me.bio = bio;
      $("ownBioText").textContent = bio || "Описание не заполнено.";
      showTelegram(tg);
      $("nickTitle").textContent = nick;
      $("tgInput").value = tg;
      try { localStorage.setItem("lumenia_hdr", JSON.stringify({ nick, avatar })); } catch (e) {}
      st.textContent = "Сохранено ✓";
    } catch (e) {
      st.textContent = "Не удалось сохранить: " + e.message +
        " (если пишет про права, попроси админа нажать «Обновить схему» в админ-панели)";
    }
    $("saveBtn").disabled = false;
  };

  // Смена пароля: нужно ввести текущий
  $("passBtn").onclick = async () => {
    const st = $("passStatus");
    st.textContent = "";
    const oldP = $("oldPass").value;
    const n1 = $("newPass1").value;
    const n2 = $("newPass2").value;

    if (!oldP) { st.textContent = "Введи текущий пароль."; return; }
    if (n1.length < 8) { st.textContent = "Новый пароль должен быть не короче 8 символов."; return; }
    if (n1 !== n2) { st.textContent = "Новые пароли не совпадают."; return; }
    if (n1 === oldP) { st.textContent = "Новый пароль должен отличаться от старого."; return; }

    $("passBtn").disabled = true;
    try {
      const cred = EmailAuthProvider.credential(me.user.email, oldP);
      await reauthenticateWithCredential(me.user, cred);
      await updatePassword(me.user, n1);
      st.textContent = "Пароль изменён ✓";
      $("oldPass").value = "";
      $("newPass1").value = "";
      $("newPass2").value = "";
    } catch (e) {
      const code = e.code || "";
      if (code === "auth/wrong-password" || code === "auth/invalid-credential") {
        st.textContent = "Текущий пароль неверный.";
      } else if (code === "auth/too-many-requests") {
        st.textContent = "Слишком много попыток. Подожди немного и попробуй снова.";
      } else if (code === "auth/weak-password") {
        st.textContent = "Слишком простой пароль.";
      } else {
        st.textContent = "Не удалось: " + e.message;
      }
    }
    $("passBtn").disabled = false;
  };

  $("logoutBtn").onclick = async () => {
    await signOut(auth);
    location.href = "index.html";
  };
}
  
