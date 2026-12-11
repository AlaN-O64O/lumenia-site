// Кто вошёл. Свой маленький модуль (а не header.js), чтобы соцсеть не зависела от шапки основного сайта.
// Вход общий с сайтом: Firebase помнит его для всего домена.
import { auth, db } from "../../js/core/firebase.js";
import { onAuthStateChanged } from "../../js/core/sdk/auth.js";
import { doc, getDoc } from "../../js/core/sdk/firestore.js";

// me = { user, uid, nick, role, isAdmin, isPremium, avatar, isMember }
//   isMember = у аккаунта есть документ users/{uid} и это не гость. Иначе правила Firestore всё равно ничего не пустят.
//   isGuest  = гостевой аккаунт (ждёт принятия админом)
let resolveReady;
export const userReady = new Promise((r) => (resolveReady = r));

let first = true;
onAuthStateChanged(auth, async (user) => {
  const me = { user: null, uid: null, nick: "", role: "", isAdmin: false, isPremium: false, avatar: "", isMember: false, isGuest: false };
  if (user) {
    me.user = user;
    me.uid = user.uid;
    try {
      const snap = await getDoc(doc(db, "users", user.uid));
      if (snap.exists()) {
        const d = snap.data();
        me.nick = d.nick || "Аккаунт";
        me.role = d.role || "player";
        me.isGuest = me.role === "guest";
        me.isMember = !me.isGuest;
        me.isAdmin = me.role === "admin" || me.role === "admin_premium";
        me.isPremium = me.role === "admin_premium";
        me.avatar = d.avatar || "";
      }
    } catch (e) {
      console.warn("Не удалось прочитать профиль:", e);
    }
  }
  if (first) { first = false; resolveReady(me); }
  else location.reload();   // вошли или вышли в другой вкладке: обновляем страницу
});
