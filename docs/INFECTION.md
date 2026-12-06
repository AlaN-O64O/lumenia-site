# Заражение (id: infected)

Вторая, «заражённая» версия анкеты персонажа (сюжет Бездны). Кнопка — звезда с шипами.
Описание: `public/js/versions/infection/index.js`; кнопка — `button.js`; трещины — `cracks.js`; стили — `public/css/versions/infection.css`.
Подключено в реестре одной строкой `infection,` (`js/config/character-features.js`).

## Хранение (Firestore)
| Где | Поле | Что это |
|---|---|---|
| `characters/{id}` | `infected` = `{ name, title, quote, avatar, arts, anketa }` | версия. Нет поля или всё пусто → кнопки нет |
| `characters/{id}/lore\|extras\|relations/{entryId}` | `infected: true` | запись заражённой версии |
| `requests/{id}` | `version: "infected"` | заявка владельца на правку заражённой анкеты (у старых заявок поля нет = обычная) |

## Кто что может
- Создаёт и правит версию: админ Premium (`edit/version-edit.html?id=ID&v=infected`). Первого Premium выдай вручную: `users/{uid}.role = "admin_premium"`.
- Обычный админ: только принять заявку игрока на правку заражённой анкеты (правила Firestore).
- Владелец персонажа: лор, доп. сведения и отношения заражённой версии, заявка на правку анкеты.

## Где подкрутить
- Цвета: блок `body.infected-page, .infected` вверху `css/versions/infection.css`.
- Скорость трещин: `animation: grow 1.4s` (строка) и `2s` (фон) там же. Убрать трещины: `.cracks, #bgc { display: none; }`.
- Ссылка сразу на заражённую анкету: `god.html?id=ID&v=infected`.
