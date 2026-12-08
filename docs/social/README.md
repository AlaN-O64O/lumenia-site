# Lumenia Social: карта файлов

План и этапы: `SOCIAL-PLAN.md`. Соцсеть живёт в `public/social/` (адрес `/social/`) и не трогает файлы основного сайта.

```
public/social/
├─ index.html              каркас: шапка, три раздела, левое меню персонажей
├─ css/social.css          стили каркаса (цвета берутся из переменных основного сайта)
└─ js/
   ├─ main.js              точка входа: вход → персонажи → текущий персонаж → каркас
   ├─ auth.js              кто вошёл (userReady → me)
   ├─ characters.js        список персонажей (кеш 5 минут), мои / все / по id
   ├─ state.js             текущий персонаж (запоминается, проверяется), ctx.me
   ├─ router.js            адрес ?view=feed|chats|profile&char=ID
   ├─ ui/avatar.js         аватарка или буква
   ├─ ui/sidebar.js        левое меню с поиском
   └─ views/               feed.js, chats.js, profile.js (пока заглушки, заменяются по этапам)
social/
├─ firestore.social.rules  блок правил соцсети (вставляется между маркерами в firestore.rules)
├─ build-rules.mjs         склейка правил: node social/build-rules.mjs → social/_combined.rules
└─ .gitignore              скрывает _combined.rules
```
