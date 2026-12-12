// Страница news-edit.html
import { userReady } from "../core/header.js";
import { db, tgPush } from "../core/firebase.js";
import { collection, doc, getDoc, getDocs, writeBatch, updateDoc, serverTimestamp } from "../core/sdk/firestore.js";
import { pickFiles, uploadImage } from "../lib/cloudinary.js";
import { $ } from "../lib/dom.js";
import { createAnketaEditor } from "../lib/editor.js";
import { loadFonts } from "../lib/fonts.js";
import { cleanHtml } from "../lib/sanitize.js";
import { startDraft } from "../lib/draft.js";

const setStatus = (text) => { $("uploadStatus").textContent = text; };
loadFonts();

const me = await userReady;
const newsId = new URLSearchParams(location.search).get("id");

if (!me.isAdmin) {
  $("denied").classList.remove("hidden");
} else {
  let n = null;
  if (newsId) {
    try {
      const s = await getDoc(doc(db, "news", newsId));
      if (s.exists()) n = s.data();
    } catch (e) { /* нет доступа */ }
  }
  if (newsId && !n) {
    $("denied").textContent = "Новость не найдена.";
    $("denied").classList.remove("hidden");
  } else {
    $("editor").classList.remove("hidden");
    $("heading").textContent = newsId ? "Правка новости" : "Новая новость";
    $("title").value = n ? n.title || "" : "";
    $("saveBtn").textContent = newsId ? "Сохранить" : "Опубликовать";
    if (newsId) { $("tgRow").classList.add("hidden"); $("tgNote").classList.remove("hidden"); }

    // обложка
    let image = n ? n.image || "" : "";
    const drawCover = () => {
      $("coverPrev").classList.toggle("hidden", !image);
      $("coverClear").classList.toggle("hidden", !image);
      if (image) $("coverPrev").src = image;
    };
    drawCover();
    $("coverBtn").onclick = async () => {
      const [file] = await pickFiles(false);
      if (!file) return;
      setStatus("Загружаю обложку…");
      try { image = await uploadImage(file, "art"); drawCover(); draft.changed(); setStatus("Готово ✓"); }
      catch (e) { setStatus("Ошибка загрузки: " + e.message); }
    };
    $("coverClear").onclick = () => { image = ""; drawCover(); draft.changed(); };

    // редактор текста
    const quill = createAnketaEditor("#quill", setStatus);
    if (n) quill.clipboard.dangerouslyPasteHTML(cleanHtml(n.html));

    // Черновик (обложка — не поле формы, её отдаём через extra)
    const draft = startDraft({
      key: "news:" + (newsId || "new"), uid: me.user.uid, quill, after: $("heading"), ids: ["title"],
      extra: { get: () => ({ image }), set: (v) => { const u = String(v.image || ""); image = u.startsWith("https://") ? u : ""; drawCover(); } }
    });

    $("saveBtn").onclick = async () => {
      $("error").textContent = "";
      const title = $("title").value.trim();
      const empty = quill.getText().trim() === "" && !quill.root.querySelector("img");
      if (!title) { $("error").textContent = "Нужен заголовок."; return; }
      if (empty) { $("error").textContent = "Текст пустой."; return; }
      const html = cleanHtml(quill.root.innerHTML);

      $("saveBtn").disabled = true;
      try {
        if (newsId) {
          await updateDoc(doc(db, "news", newsId), { title, html, image, updatedAt: serverTimestamp() });
        } else {
          // Одним пакетом: сама новость + сообщение во «Входящие» каждому участнику (кроме автора)
          const users = await getDocs(collection(db, "users"));
          const newsRef = doc(collection(db, "news"));
          const writes = [
            [newsRef, {
              title, html, image,
              tg: $("tg").checked,          // если true — ниже tgPush отправит новость в Telegram через воркер
              author: me.nick,
              authorUid: me.user.uid,
              createdAt: serverTimestamp()
            }]
          ];
          for (const u of users.docs) {
            if (u.id === me.user.uid) continue;
            if (u.data().role === "guest") continue;   // гостям новости недоступны
            writes.push([doc(collection(db, "users", u.id, "inbox")), {
              type: "news",
              newsId: newsRef.id,
              title,
              authorNick: me.nick,
              actorUid: me.user.uid,
              actorNick: me.nick,
              createdAt: serverTimestamp(),
              read: false
            }]);
          }
          // в одном пакете не больше 500 записей; новость идёт в первом
          for (let i = 0; i < writes.length; i += 400) {
            const batch = writeBatch(db);
            writes.slice(i, i + 400).forEach(([ref, data]) => batch.set(ref, data));
            await batch.commit();
          }
          if ($("tg").checked) await tgPush("news", newsRef.id);
        }
        draft.clear();
        location.href = "admin.html?tab=news";
      } catch (e) {
        $("error").textContent = "Не удалось сохранить: " + e.message;
        $("saveBtn").disabled = false;
      }
    };
  }
}
  
