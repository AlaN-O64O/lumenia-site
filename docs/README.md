# Lumenia — карта проекта

Сайт лежит в `public/`, выкладка: `firebase deploy --only hosting`. Живой адрес: https://lumenia-gods.web.app
Firebase на бесплатном тарифе **Spark**: серверных функций нет, всё делает браузер.
Telegram-уведомления идут через Cloudflare Worker (`tgPush` в `js/core/firebase.js`). Копия его кода — `worker/telegram-worker.js`,
в Cloudflare её вставляют вручную.

```
CLAUDE.md                       конституция проекта для Claude (что это, где что, правила)
firebase.json, .firebaserc      настройки Firebase (hosting берёт папку public/)
firestore.rules                 правила базы (основной сайт + блок соцсети между маркерами SOCIAL RULES)
social/                         правила соцсети и их сборка (см. docs/social/README.md)
worker/                         копия Cloudflare-воркера: Telegram + удаление аккаунтов (на сайт не выкладывается,
                                настройка — worker/README.md)
docs/                           эта документация
public/                         всё, что видит браузер
├─ *.html                       публичные страницы: index, story, world, gods, god, profile, inbox, admin, join (вступление), 404
├─ img/default-avatar.png       ★ базовая аватарка участника без своей (кладёт автор; нет файла — буква ника)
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
                                    rich-view, human (Людской мир), world-scene (переход между мирами), telegram (ТГ-юз),
                                    draft (черновики форм в браузере: автосохранение, «Сбросить черновик»)
     pages/                         скрипт каждой страницы; pages/god/ — страница персонажа по частям
```

Страницы в `edit/` имеют `<base href="../">`, поэтому все пути внутри них пишутся так же, как на главных страницах.
Версия Firebase SDK меняется в трёх файлах `js/core/sdk/*.js`.

## Гости (вступление без админа)
- `join.html` → `js/pages/join.js`: гость сам заводит аккаунт — логин, пароль, Telegram (обязателен).
  В `users/{uid}` роль `guest`, ник = логин; в `logins/{uid}` — логин.
- Гость может подать **одну** заявку на персонажа: её номер всегда `requests/guest_<uid>` (`god-edit.js`).
  Отклонённую — удалить и подать заново. Статус заявки гостю виден на `gods.html`.
- Гость не может: менять ник/аву/«О себе», комментировать, править лор/отношения, заходить в Цвитор, читать новости.
- Игроком его делает админ: админ-панель → «Аккаунты» → «Принять как игрока» (роль `player` + карточка `profiles/{uid}`).
  Принятие анкеты роль не меняет.
- Удаление аккаунтов (гостей и игроков) — кнопка «Удалить» в админ-панели; делает воркер по сервисному ключу.
  Гости без анкеты (или 5 дней после отказа) удаляются сами раз в сутки. Подробно — `worker/README.md`.

## Анкета для Telegram
На странице персонажа у админов кнопки «📋 Копировать анкету» (вся анкета открытой версии, с жирным/курсивом и ссылками
на арты) и «⬇ Скачать арты» — `js/pages/god/tg-copy.js`.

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
