# Lumenia Social: карта файлов

История разработки по этапам: `SOCIAL-PLAN.md` (всё сделано). Соцсеть живёт в `public/social/` (адрес `/social/`) и не трогает файлы основного сайта
(кроме одной строки `import "./social-link.js";` в `core/header.js` и самого файла `core/social-link.js`: плашка-ссылка).

```
public/social/
├─ index.html              каркас: шапка, три раздела, левое меню персонажей
├─ css/social.css          каркас (цвета берутся из переменных основного сайта)
├─ css/feed.css            лента, посты, окошко «написать пост», кнопки .soc-btn
└─ js/
   ├─ main.js              точка входа: вход → персонажи → текущий персонаж → каркас
   ├─ auth.js              кто вошёл (userReady → me)
   ├─ characters.js        список персонажей (кеш 5 минут), мои / все / по id
   ├─ state.js             текущий персонаж (запоминается, проверяется), ctx.me
   ├─ router.js            адрес ?view=feed|chats|profile&char=ID
   ├─ posts.js             посты в Firestore (soc_posts): страница ленты, создать, править, удалить
   ├─ reactions.js         лайки/дизлайки (soc_reactions): поставить/сменить/снять, мои реакции, список лайкнувших
   ├─ profiles.js          профили (soc_profiles): своя аватарка и описание, числа для шапки профиля
   ├─ comments.js          комментарии (soc_comments): страница, написать, удалить (с ответами)
   ├─ relations.js         подписки (soc_follows) и чёрный список (soc_blocks)
   ├─ chats.js             личные и групповые чаты (soc_chats, messages, soc_reads, soc_invites)
   ├─ aliases.js           свои имена и фото для собеседников, видны только тебе (soc_aliases)
   ├─ presence.js          «был в сети» (soc_presence)
   ├─ notifs.js            уведомления (soc_notifs), экран в views/notifs.js
   ├─ ui/chat-info.js      окна чатов: собеседник, профиль группы, создание группы, просмотр фото
   ├─ ui/avatar.js         аватарка или буква
   ├─ ui/sidebar.js        левое меню с поиском
   ├─ ui/post-card.js      карточка поста + кнопки 👍 👎 💬 🔁
   ├─ ui/comments-box.js   комментарии под постом (ответы на один уровень)
   ├─ ui/reactors-modal.js окно «кто лайкнул / дизлайкнул»
   ├─ ui/post-list.js      общий список постов (лента и профиль): страницы, мои реакции, оригиналы репостов
   ├─ ui/repost-modal.js   окно репоста с комментарием
   ├─ ui/profile-editor.js окно «Изменить аватарку и описание»
   ├─ ui/modal.js          простое всплывающее окно
   ├─ ui/time.js           «5 мин назад»
   └─ views/               экраны: feed.js (лента), profile.js (профиль), chats.js (чаты), notifs.js (уведомления)
social/
├─ firestore.social.rules  блок правил соцсети (вставляется между маркерами в firestore.rules)
├─ build-rules.mjs         склейка правил: node social/build-rules.mjs → firestore.rules (+ копия social/_combined.rules)
└─ .gitignore              когда-то скрывал _combined.rules; сейчас этот файл хранится в git (копия firestore.rules)
```

Счётчики поста (likes, dislikes, comments, reposts) меняются только вместе с полем `act` — id реакции,
комментария или репоста, который создаётся/удаляется в том же пакете. Правила сверяют сдвиг счётчика с этим документом.
Отметки «прочитано» (`soc_reads`) у каждого человека свои: id `чат_персонаж_uid`, читать можно только свои.
