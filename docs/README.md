# Lumenia — карта проекта

Деплой не изменился: `firebase deploy --only hosting`. Сайт лежит в `public/`, бот — в `functions/`.

```
firebase.json, .firebaserc      настройки Firebase (hosting теперь берёт папку public/)
firestore.rules                 правила базы (деплой правил — как раньше, через консоль или CLI)
functions/                      Telegram-бот (без изменений)
docs/                           эта документация
public/                         всё, что видит браузер
├─ *.html                       публичные страницы на прежних адресах (бот ссылается на admin.html)
│    index, story, world, gods, god, profile, inbox, admin, 404
├─ edit/                        страницы правки (лор, отношения, доп. сведения, новости, заявка, анкета, версия)
├─ css/
│    main.css                   точка входа: порядок импортов = порядок каскада, не менять
│    base/ components/ pages/   обычное оформление
│    themes/day-night.css       тема день/ночь и обои
│    versions/                  switch.css (общее), infection.css, fusion.css
│    effects/chaos.css          Хаос
└─ js/
     config/character-features.js   ★ РЕЕСТР кнопок-версий и эффектов — править только его
     config/anketa-template.js      заготовка текста анкеты
     versions/engine.js             движок версий (читает реестр)
     versions/theme.js              автотема для новых версий
     versions/infection/            заражение (описание, кнопка, трещины)
     versions/fusion/               кнопка-солнце и пламя Слияния
     effects/chaos.js               дрожащие буквы
     core/                          firebase, шапка и вход, тема сайта, уведомления; sdk/ — версия Firebase SDK
     lib/                           общие помощники: dom, editor (Quill), character-fields, sanitize, cloudinary, fonts
     pages/                         скрипт каждой страницы; pages/god/ — страница персонажа по частям
```

Страницы в `edit/` имеют `<base href="../">`, поэтому все пути внутри них пишутся так же, как на главных страницах.
Версия Firebase SDK меняется в трёх файлах `js/core/sdk/*.js` (раньше — в каждой странице).

См. также: `КАК-ДОБАВИТЬ-КНОПКУ.md`, `ЗАРАЖЕНИЕ.md`.
