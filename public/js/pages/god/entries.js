// Вкладки «Лор» (временная линия) и «Доп. сведения» (карточки) на странице персонажа.
import { db } from "../../core/firebase.js";
import { doc, collection, getDocs, query, where, deleteDoc } from "../../core/sdk/firestore.js";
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

  const list = $(cfg.listId);
  list.innerHTML = "";
  list.classList.add(cfg.listClass);   // вернуть класс, который снимается при пустом списке
  if (entries.length === 0) {
    list.classList.remove(cfg.listClass);
    list.innerHTML = '<p class="muted">Записей пока нет.</p>';
    return;
  }

  for (const e of entries) {
    const box = el("div", cfg.entryClass + (e.hidden ? " hidden-entry" : ""));
    box.insertAdjacentHTML("afterbegin", decorCorner);   // уголок-украшение версии (у заражённой — трещина)

    if (cfg.sub === "extras") {
      box.append(el("div", "kind-badge", KINDS[e.kind] || KINDS.other));
    }

    box.append(el("div", "t-meta", fmt(e.createdAt) + " · " + (e.author || "") +
      (e.updatedAt ? " · изменено" : "") + (e.hidden ? " · скрыто" : "")));

    if (e.title) box.append(el("div", "t-title", e.title));

    box.append(richView(e.html).wrap);

    const mine = !!me.user && e.authorUid === me.user.uid && isOwner;
    if (isAdmin || mine) {
      box.append(entryActions({
        editHref: cfg.editPage + "?char=" + charId + "&id=" + e.id + (entryVer(e) ? "&v=" + entryVer(e) : ""),
        confirmText: "Удалить запись насовсем? Вернуть её будет нельзя.",
        remove: () => deleteDoc(doc(db, "characters", charId, cfg.sub, e.id)),
        backHref: "god.html?id=" + charId + "&tab=" + cfg.tab + vq()   // остаёмся в своей версии
      }));
    }
    list.append(box);
  }
}
