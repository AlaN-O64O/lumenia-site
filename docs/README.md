# Lumenia — карта проекта

Сайт лежит в `public/`, выкладка: `firebase deploy --only hosting`. Живой адрес: https://lumenia-gods.web.app
Firebase на бесплатном тарифе **Spark**: серверных функций нет, всё делает браузер.
Telegram-уведомления идут через Cloudflare Worker (`tgPush` в `js/core/firebase.js`), его код живёт в Cloudflare, не здесь.

```
CLAUDE.md                       конституция проекта для Claude (что это, где что, правила)
firebase.json, .firebaserc      настройки Firebase (hosting берёт папку public/)
firestore.rules                 правила базы (основной сайт + блок соцсети между маркерами SOCIAL RULES)
social/                         правила соцсети и их сборка (см. docs/social/README.md)
docs/                           эта документация
public/                         всё, что видит браузер
├─ *.html                       публичные страницы: index, story, world, gods, god, profile, inbox, admin, 404
├─ edit/                        страницы правки (лор, отношения, доп. сведения, новости, заявка, анкета, версия)
├─ social/                      соцсеть «Цвитор» (адрес /social/), карта файлов в docs/social/README.md
├─ css/
│    main.css                   точка входа: порядок импортов = порядок каскада, не менять
│    base/ components/ pages/   обычное оформление
│    themes/day-night.css       тема день/ночь и обои
│    versions/                  switch.css (общее для кнопок-версий) + своё оформление версий
│    effects/chaos.css          Хаос
└─ js/
     config/character-features.js   ★ РЕЕСТР кнопок-версий и эффектов — править только его
     config/anketa-template.js      заготовка текста анкеты
     versions/engine.js             движок версий (читает реестр)
     versions/theme.js              автотема для новых версий
     versions/infection/            Заражение (описание, кнопка, трещины)
     versions/fusion/               Слияние: кнопка-солнце и пламя
     versions/shatter/              Дробление: кнопка-кружок с трещинами
     versions/distorted/            Искажённая форма: символ, кнопка, эффекты
     effects/chaos.js               Хаос: дрожащие буквы
     core/                          firebase, шапка и вход, тема сайта, уведомления; sdk/ — версия Firebase SDK
     lib/                           общие помощники: dom, editor (Quill), character-fields, sanitize, cloudinary, fonts,
                                    rich-view, human (Людской мир), world-scene (переход между мирами)
     pages/                         скрипт каждой страницы; pages/god/ — страница персонажа по частям
```

Страницы в `edit/` имеют `<base href="../">`, поэтому все пути внутри них пишутся так же, как на главных страницах.
Версия Firebase SDK меняется в трёх файлах `js/core/sdk/*.js`.

## Версии персонажей (кнопки в реестре)
| id | Название | У кого |
|---|---|---|
| `infected` | Заражение | у всех, создаёт админ Premium (подробно: `INFECTION.md`) |
| `fusion` | Слияние | Бог Солнца и Света |
| `shatter` | Дробление | Эвриэль |
| `distorted` | Искажённая форма | Пьер (включена всегда, вернуться к обычной нельзя) |
| `chaos` | Хаос (эффект без кнопки) | один персонаж |

## Правила базы
- `firestore.rules` — полные правила (на него указывает `firebase.json`).
- Правила соцсети правятся в `social/firestore.social.rules`, потом `node social/build-rules.mjs` вставляет их
  в `firestore.rules` между маркерами и кладёт ту же копию в `social/_combined.rules`.
- Проверить, что правила собираются (ничего не публикуя): `firebase deploy --only firestore:rules --dry-run`.
- Выложить: `firebase deploy --only firestore:rules` или вставить файл в консоль Firebase → Firestore → Правила.
- Логины для входа лежат в закрытой коллекции `logins/{uid}` (видят только админы), а не в `users`.

См. также: `HELP-WITH-NEW-BUTTON.md` (как добавить версию), `INFECTION.md` (Заражение), `HISTORY.md` (старая история правок),
`REFACTOR-PLAN.md` (план наведения порядка), `social/` (соцсеть).
