# Lumenia — конституция проекта

Общие законы — в `D:\Claude\CLAUDE.md`, они действуют и здесь.

## Что это
Сайт текстовой ролевой **Lumenia**, где автор — участник. Боги (персонажи игроков) с анкетами,
интерактивная карта мира с локациями, сюжет (разделы → ветки → главы), профили, входящие/новости,
админ-панель, и встроенная соцсеть **«Цвитор»** (`/social/`), где пишут от лица персонажей.
Многое придумано на ходу, «под вдохновение» — структура местами разрослась органически.

## Технологии
- **Чистый HTML/CSS/JS** (ES-модули), без фреймворков и сборщиков. Так и оставляем.
- **Firebase**, проект `lumenia-gods`: Auth (почта+пароль), Firestore (база), Hosting.
  Живой сайт: https://lumenia-gods.web.app
- **Cloudinary** — картинки (`public/js/lib/cloudinary.js`).
- **Quill** — редактор текста анкет (`lib/editor.js`).
- **Telegram**: работает **Cloudflare Worker** (`tgPush` в `core/firebase.js`). Копия его кода — `worker/telegram-worker.js`;
  выкладывается вручную в Cloudflare (автор вставляет код сам), `firebase deploy` его не трогает.
  Воркер ещё и удаляет аккаунты (сервисный ключ `FIREBASE_SA` в секретах Cloudflare, расписание Cron) — `worker/README.md`.
  Тариф Firebase — **Spark**, платного (Blaze) не будет: никаких Cloud Functions. Старый бот на Functions удалён.

## Стиль текстов на сайте
- К игрокам обращаемся на **«ты»** — и на основном сайте, и в Цвиторе.
- Где «ты» потребовало бы рода (отклонил/отклонила), пишем безлично: «Заявка отклонена».

## Где что лежит
- `public/` — всё, что видит браузер. Подробная карта — `docs/README.md`.
- `public/js/pages/` — скрипт каждой страницы; `pages/god/` — страница персонажа по частям.
- `public/js/config/character-features.js` — ★ реестр кнопок-версий персонажей (Заражение, Слияние…).
  Как добавить новую — `docs/HELP-WITH-NEW-BUTTON.md`.
- `public/css/main.css` — точка входа стилей; **порядок импортов не менять**.
- `public/edit/*.html` имеют `<base href="../">` — пути внутри пишутся как с корня `public/`.
- Версия Firebase SDK — только в `public/js/core/sdk/*.js`.
- `public/social/` — соцсеть Цвитор, карта файлов в `docs/social/README.md`, план — `docs/social/SOCIAL-PLAN.md`.
- `firestore.rules` — полные правила базы (подключены в `firebase.json`). Блок соцсети между маркерами
  `SOCIAL RULES START/END` правится в `social/firestore.social.rules`, потом `node social/build-rules.mjs`
  вставляет его в `firestore.rules` (и кладёт копию в `social/_combined.rules` для консоли Firebase).
  Проверка без выкладки: `firebase deploy --only firestore:rules --dry-run`.
- В правилах `versionsAnketaOnly()` перечислены id новых версий из реестра — новую версию дописывать и туда.
- `docs/HISTORY.md` — история правок (пути там старые, до рефакторинга).

## Роли
`guest`, `player`, `admin`, `admin_premium`. В коде: `me.isAdmin` (админ или Premium), `me.isPremium`,
`me.isGuest`, `me.isMember` (вошёл и не гость) — `core/header.js`.
Гость сам вступает через `join.html`, подаёт одну анкету (`requests/guest_<uid>`); игроком его делает админ
кнопкой в админ-панели. Подробно — `docs/README.md`, раздел «Гости». Для «может ли участвовать» проверять `me.isMember`, а не `me.user`.

## Важные правила кода
- Текст пользователей выводить **только** через `textContent` или `sanitize` — никогда `innerHTML` с пользовательскими данными.
- Писать в том же стиле, что и существующий код; переиспользовать `lib/*`, не дублировать.
- Firebase Spark (бесплатный тариф) — беречь чтения/записи в базу.

## Выкладка (влияет на живой сайт!)
- Сайт: `firebase deploy --only hosting`.
- Правила базы: через консоль Firebase или `firebase deploy --only firestore:rules`.
- GitHub (`origin`, ветка `main`) — хранилище кода; `git push` сам по себе сайт **не** меняет.
- Деплой и push — только по прямой просьбе автора.
