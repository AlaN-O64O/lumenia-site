// Вкладки «Лор» (временная линия) и «Доп. сведения» (карточки) на странице персонажа.
import { db } from "../../core/firebase.js";
import { doc, collection, getDocs, query, where, deleteDoc, writeBatch, updateDoc } from "../../core/sdk/firestore.js";
import { $, el, fmt } from "../../lib/dom.js";
import { richView } from "../../lib/rich-view.js";
import { entryVer, decorCorner } from "../../versions/engine.js";
import { state, vq } from "./state.js";
import { entryActions } from "./entry-actions.js";

const KINDS = { fact: "💡 Факт", headcanon: "💭 Хэдканон", note: "📝 Заметка", other: "✨ Другое" };

export const LORE = {
  sub: "lore", listId: "loreList", barId: "loreBar", addId: "addLore",
  editPage: "edit/lore-edit.html", listClass: "timeline", entryClass: "t-entry",
  hiddenFilter: true, tab: "lore"
};
// Порядок доп. сведений: закреплённые сверху, дальше по полю order (меньше — выше).
// У записи без order ключ = минус время создания, поэтому по умолчанию новые идут первыми,
// и новая запись появляется наверху даже после ручной перестановки.
const sortKey = (e) => (typeof e.order === "number" ? e.order : -(e.createdAt ? e.createdAt.toMillis() : 0));
const byPinAndOrder = (a, b) => (!!b.pinned - !!a.pinned) || (sortKey(a) - sortKey(b));

export const EXTRA = {
  sub: "extras", listId: "extraList", barId: "extraBar", addId: "addExtra",
  editPage: "edit/extra-edit.html", listClass: "x-list", entryClass: "x-card",
  hiddenFilter: false, tab: "extra"
};

// Читает записи один раз (state.cache), а при каждом показе фильтрует по открытой версии
export async function initEntries(cfg) {
  const { me, id: charId, c: ch } = state;
  const isAdmin = me.isAdmin;
  const isOwner = !!me.isMember && (ch.ownerUids || []).includes(me.user.uid);

  if (isAdmin || isOwner) {
    $(cfg.addId).href = cfg.editPage + "?char=" + charId + vq();   // новая запись попадёт в ту версию, что открыта
    $(cfg.barId).classList.remove("hidden");
  }

  if (!state.cache[cfg.sub]) {
    const col = collection(db, "characters", charId, cfg.sub);
    const snap = await getDocs(cfg.hiddenFilter && !isAdmin ? query(col, where("hidden", "==", false)) : col);
    const time = (e) => (e.createdAt ? e.createdAt.toMillis() : 0);
    state.cache[cfg.sub] = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => time(b) - time(a));
  }
  const entries = state.cache[cfg.sub].filter((e) => entryVer(e) === state.view);
  if (cfg.sub === "extras") entries.sort(byPinAndOrder);

  const list = $(cfg.listId);
  list.innerHTML = "";
  list.classList.add(cfg.listClass);   // вернуть класс, который снимается при пустом списке
  if (entries.length === 0) {
    list.classList.remove(cfg.listClass);
    list.innerHTML = '<p class="muted">Записей пока нет.</p>';
    return;
  }

  entries.forEach((e, i) => {
    const box = el("div", cfg.entryClass + (e.hidden ? " hidden-entry" : ""));
    box.insertAdjacentHTML("afterbegin", decorCorner);   // уголок-украшение версии (у заражённой — трещина)

    if (cfg.sub === "extras") {
      const badges = el("div", "x-badges");
      if (e.pinned) badges.append(el("span", "kind-badge pin-badge", "📌 Закреплено"));
      badges.append(el("span", "kind-badge", KINDS[e.kind] || KINDS.other));
      box.append(badges);
    }

    box.append(el("div", "t-meta", fmt(e.createdAt) + " · " + (e.author || "") +
      (e.updatedAt ? " · изменено" : "") + (e.hidden ? " · скрыто" : "")));

    if (e.title) box.append(el("div", "t-title", e.title));

    box.append(richView(e.html).wrap);

    const mine = !!me.user && e.authorUid === me.user.uid && isOwner;
    let act = null;
    if (isAdmin || mine) {
      act = entryActions({
        editHref: cfg.editPage + "?char=" + charId + "&id=" + e.id + (entryVer(e) ? "&v=" + entryVer(e) : ""),
        confirmText: "Удалить запись насовсем? Вернуть её будет нельзя.",
        remove: () => deleteDoc(doc(db, "characters", charId, cfg.sub, e.id)),
        backHref: "god.html?id=" + charId + "&tab=" + cfg.tab + vq()   // остаёмся в своей версии
      });
    }
    // Порядок и закреп доп. сведений: владелец персонажа и админы, для любых записей персонажа
    if (cfg.sub === "extras" && (isAdmin || isOwner)) {
      act = act || el("div", "t-actions");
      act.append(...orderControls(cfg, entries, i));
    }
    if (act) box.append(act);
    list.append(box);
  });
}

// Кнопки «📌 Закрепить», «↑», «↓» под карточкой доп. сведений. Двигают только внутри своей группы
// (закреплённые / обычные). После записи в базу список перерисовывается из кеша, без перезагрузки.
function orderControls(cfg, entries, i) {
  const e = entries[i];
  const ref = (x) => doc(db, "characters", state.id, cfg.sub, x.id);
  const redraw = () => initEntries(cfg);
  const fail = (err) => alert("Не удалось: " + err.message);

  const pin = el("a", "muted", e.pinned ? "Открепить" : "📌 Закрепить");
  pin.onclick = async () => {
    try {
      await updateDoc(ref(e), { pinned: !e.pinned });
      e.pinned = !e.pinned;
      redraw();
    } catch (err) { fail(err); }
  };

  // Поменять местами с соседом: обмениваемся ключами порядка (две записи одним пакетом)
  const move = async (dir) => {
    const other = entries[i + dir];
    let a = sortKey(e), b = sortKey(other);
    if (a === b) b = a + dir;   // одинаковое время создания — просто сдвигаем на единицу
    try {
      const batch = writeBatch(db);
      batch.update(ref(e), { order: b });
      batch.update(ref(other), { order: a });
      await batch.commit();
      e.order = b; other.order = a;
      redraw();
    } catch (err) { fail(err); }
  };
  const arrow = (text, title, dir) => {
    const n = entries[i + dir];
    if (!n || !!n.pinned !== !!e.pinned) return null;   // край списка или граница групп
    const a = el("a", "muted", text);
    a.title = title;
    a.onclick = () => move(dir);
    return a;
  };

  return [pin, arrow("↑", "Выше", -1), arrow("↓", "Ниже", 1)].filter(Boolean);
}
