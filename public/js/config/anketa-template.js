// Заготовка текста анкеты для нового персонажа или новой версии. Одна на всех: обычную, заражённую, Слияние.
// Её можно менять как угодно — она подставляется только в пустой редактор.
const DIV = '<p class="ql-align-center">✦•┈๑⋅⋯ ⋯⋅๑┈·✦</p>';
const label = (text) => '<h2 class="ql-align-center">' + text + '</h2><p><br></p>';

export const ANKETA_TEMPLATE =
  DIV +
  '<h2 class="ql-align-center">.✦ ˖Титул Бога .✦ ˖</h2><p><br></p>' +
  label("Имя") + label("Пол") + label("Внешность") +
  DIV +
  label("Характер") + label("Страхи") + label("Увлечения") + label("Биография") +
  DIV +
  label("Способности") + label("Оружие") + label("Слабости") +
  DIV +
  label("Голос") +
  DIV;


// Шаблон людского обличия: короче божественного, без лора и отношений
export const HUMAN_TEMPLATE =
  DIV +
  label("Краткое описание") +
  DIV +
  label("Имя") + label("Возраст") + label("Занятие") +
  label("Внешность") + label("Характер") +
  DIV +
  label("Голос") +
  DIV +
  label("Прочее") +
  DIV;