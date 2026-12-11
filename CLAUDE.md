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
- **Telegram**: работает **Cloudflare Worker** (`tgPush` в `core/firebase.js`). Код воркера в этом репозитории не лежит.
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
- `firestore.rules` — правила базы. Блок соцсети между маркерами `SOCIAL RULES START/END`
  собирается из `social/firestore.social.rules` командой `node social/build-rules.mjs` → `social/_combined.rules`
  (полный файл, его вставляют в консоль Firebase). ⚠️ На 2026-12-12 `firestore.rules` отставал от `_combined.rules`.
- `docs/HISTORY.md` — история правок (пути там старые, до рефакторинга).

## Роли
`player`, `admin`, `admin_premium`. В коде: `me.isAdmin` (админ или Premium), `me.isPremium` (`core/header.js`).

## Важные правила кода
- Текст пользователей выводить **только** через `textContent` или `sanitize` — никогда `innerHTML` с пользовательскими данными.
- Писать в том же стиле, что и существующий код; переиспользовать `lib/*`, не дублировать.
- Firebase Spark (бесплатный тариф) — беречь чтения/записи в базу.

## Выкладка (влияет на живой сайт!)
- Сайт: `firebase deploy --only hosting`.
- Правила базы: через консоль Firebase или `firebase deploy --only firestore:rules`.
- GitHub (`origin`, ветка `main`) — хранилище кода; `git push` сам по себе сайт **не** меняет.
- Деплой и push — только по прямой просьбе автора.
