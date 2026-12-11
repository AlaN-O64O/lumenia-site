// Страница join.html: гость сам создаёт гостевой аккаунт (логин + пароль + Telegram).
// Гость может подать одну анкету персонажа и сменить свой ТГ; ник и аватарка — после того,
// как админ в админ-панели нажмёт «Принять как игрока». Ник гостя = его логин.
import { userReady, holdReloadOnLogin } from "../core/header.js";
import { auth, db } from "../core/firebase.js";
import { createUserWithEmailAndPassword, deleteUser } from "../core/sdk/auth.js";
import { doc, writeBatch, serverTimestamp } from "../core/sdk/firestore.js";
import { $ } from "../lib/dom.js";
import { cleanTelegram, TG_OK } from "../lib/telegram.js";

const me = await userReady;

if (me.user) {
  $("msg").textContent = me.isGuest
    ? "У тебя уже есть гостевой аккаунт. Предложить персонажа можно на странице «Боги»."
    : "Ты уже в аккаунте — вступать заново не нужно.";
  $("msg").classList.remove("hidden");
} else {
  $("joinForm").classList.remove("hidden");

  const st = $("joinStatus");
  $("joinBtn").onclick = async () => {
    st.textContent = "";
    const login = $("jLogin").value.trim().toLowerCase();
    const p1 = $("jPass1").value;
    const p2 = $("jPass2").value;
    const tg = cleanTelegram($("jTg").value);

    if (!/^[a-z0-9._-]{3,20}$/.test(login)) {
      st.textContent = "Логин: 3–20 символов, латиница, цифры, точка, дефис или подчёркивание.";
      return;
    }
    if (p1.length < 8) { st.textContent = "Пароль должен быть не короче 8 символов."; return; }
    if (p1 !== p2) { st.textContent = "Пароли не совпадают."; return; }
    if (!TG_OK.test(tg)) {
      st.textContent = "Telegram обязателен: 5–32 символа, латиница, цифры и подчёркивание.";
      return;
    }

    $("joinBtn").disabled = true;
    st.textContent = "Создаю аккаунт…";
    holdReloadOnLogin();   // шапка не перезагрузит страницу, пока мы пишем в базу
    let cred;
    try {
      cred = await createUserWithEmailAndPassword(auth, login + "@lumenia.local", p1);
    } catch (e) {
      const code = e.code || "";
      st.textContent =
        code === "auth/email-already-in-use" ? "Логин «" + login + "» уже занят, придумай другой." :
        code === "auth/weak-password" ? "Слишком простой пароль." :
        code === "auth/too-many-requests" ? "Слишком много попыток. Подожди немного." :
        "Не удалось создать аккаунт: " + e.message;
      $("joinBtn").disabled = false;
      return;
    }

    try {
      const uid = cred.user.uid;
      const batch = writeBatch(db);
      batch.set(doc(db, "users", uid), {
        nick: login, role: "guest", avatar: "", bio: "", telegram: tg, createdAt: serverTimestamp()
      });
      batch.set(doc(db, "logins", uid), { login });   // логин видят только админы
      await batch.commit();
    } catch (e) {
      // База не приняла документы — убираем пустой аккаунт входа, чтобы логин не «завис» занятым
      try { await deleteUser(cred.user); } catch (e2) { console.warn(e2); }
      st.textContent = "Не удалось сохранить аккаунт: " + e.message;
      $("joinBtn").disabled = false;
      return;
    }

    st.textContent = "Готово! Открываю анкету…";
    location.href = "edit/god-edit.html";
  };
}
