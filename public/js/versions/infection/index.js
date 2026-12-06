// ══════════════════════════════════════════════════════════════════════════════════
//  ЗАРАЖЕНИЕ (id: infected) — «заражённая» версия анкеты (Бездна).
//  Это самая большая версия, поэтому она собрана здесь отдельно, а в реестре
//  (js/config/character-features.js) только подключена одной строкой.
//
//  Файлы заражения:
//    js/versions/infection/index.js   — этот файл: описание версии
//    js/versions/infection/button.js  — кнопка-звезда с шипами
//    js/versions/infection/cracks.js  — трещины (в строке, в карточке, в углу записей, на фоне страницы)
//    css/versions/infection.css       — оформление: фиолетовая тема, кнопка, трещины
//
//  Кто правит: только админ Premium (отвечающий за сюжет Бездны и админ Premium).
//  Обычный админ может одно: принять заявку игрока на правку заражённой анкеты (правила Firestore).
//  Хранение: characters/{id}.infected = { name, title, quote, avatar, arts, anketa };
//            записи лора/отношений/доп. сведений заражённой версии помечены infected: true.
// ══════════════════════════════════════════════════════════════════════════════════
import { THORN_BUTTON_HTML } from "./button.js";
import { CRACKS_ROW, CRACKS_CORNER, mountBgCracks } from "./cracks.js";

export const infection = {
  id: "infected",
  legacy: true,                      // данные лежат в characters/{id}.infected (как было до реестра)
  css: "own",                        // тема описана вручную в css/versions/infection.css
  label: "Заражение",
  appliesTo: "all",                  // заражённую версию можно создать любому персонажу
  editors: { premium: true },
  editBtnClass: "btn-infect",        // класс кнопки «Редактировать…» (так назван в css/versions/infection.css)
  button: { className: "thorn-btn", html: THORN_BUTTON_HTML },
  decor: { row: CRACKS_ROW, corner: CRACKS_CORNER },   // трещины, которые вставляются в каждую строку/карточку/запись
  mount: mountBgCracks,              // трещины на фоне страницы, когда у бога есть заражённая версия
  texts: {
    hintOn: "Вернуть обычную версию", hintOff: "Показать заражённую версию",
    heading: "Заражённая версия: ", headingNew: "Новая заражённая версия: ",
    anketa: "Анкета (заражённая версия)", del: "Удалить заражённую версию",
    confirmDel: "Удалить заражённую версию? Её имя, титул, цитата, арты и анкета пропадут.",
    name: "Имя (заражённое)", title: "Титул Бога (заражённый)", quote: "Цитата (заражённая)",
    edit: "Редактировать заражённую версию", create: "+ Создать заражённую версию",
    pageTitle: "Заражённая версия — Lumenia", requestTitle: " — заражённая версия"
  }
};
