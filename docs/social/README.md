# Lumenia Social: карта файлов

План и этапы: `SOCIAL-PLAN.md`. Соцсеть живёт в `public/social/` (адрес `/social/`) и не трогает файлы основного сайта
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
   ├─ posts.js             посты в Firestore (soc_posts): страница ленты, создать, удалить
   ├─ ui/avatar.js         аватарка или буква
   ├─ ui/sidebar.js        левое меню с поиском
   ├─ ui/post-card.js      карточка поста
   ├─ ui/time.js           «5 мин назад»
   └─ views/               feed.js (готово, этап 1), chats.js и profile.js (пока заглушки)
social/
├─ firestore.social.rules  блок правил соцсети (вставляется между маркерами в firestore.rules)
├─ build-rules.mjs         склейка правил: node social/build-rules.mjs → social/_combined.rules
└─ .gitignore              скрывает _combined.rules
```
