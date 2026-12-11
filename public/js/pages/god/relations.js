// Вкладка «Отношения» на странице персонажа.
import { db } from "../../core/firebase.js";
import { doc, collection, getDocs, query, where, deleteDoc } from "../../core/sdk/firestore.js";
import { $, el, fmt, avatarCircle } from "../../lib/dom.js";
import { richView } from "../../lib/rich-view.js";
import { entryVer, decorCorner, getVersion } from "../../versions/engine.js";
import { state, vq } from "./state.js";
import { entryActions } from "./entry-actions.js";

export async function initRelations() {
  const { me, id: charId, c: ch } = state;
  const isAdmin = me.isAdmin;
  const isOwner = !!me.isMember && (ch.ownerUids || []).includes(me.user.uid);
  const sees = isAdmin || isOwner;

  if (sees) {
    $("addRel").href = "edit/relation-edit.html?char=" + charId + vq();
    $("relBar").classList.remove("hidden");
  }

  // не-владельцы получают только принятые (правила требуют, чтобы запрос это говорил)
  if (!state.cache.relations) {
    const col = collection(db, "characters", charId, "relations");
    const snap = await getDocs(sees ? col : query(col, where("status", "==", "approved")));
    const time = (e) => (e.createdAt ? e.createdAt.toMillis() : 0);
    state.cache.relations = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => time(b) - time(a));
  }
  const entries = state.cache.relations.filter((e) => entryVer(e) === state.view);

  const list = $("relList");
  list.innerHTML = "";
  if (entries.length === 0) {
    list.innerHTML = '<p class="muted">Отношений пока нет.</p>';
    return;
  }

  for (const e of entries) {
    const box = el("div", "x-card" + (e.status === "pending" ? " hidden-entry" : ""));
    box.insertAdjacentHTML("afterbegin", decorCorner);

    // верхняя строка: адресат, статус и название записи. Лежат в одной строке и переносятся вместе
    const top = el("div", "rel-top");

    // шапка: аватарка и имя адресата (ссылка на его страницу)
    const head = el("a", "rel-head");
    head.href = "god.html?id=" + e.toId + (e.toVer ? "&v=" + e.toVer : "");   // ссылка открывает нужную версию
    head.append(avatarCircle(e.toAvatar, e.toName), el("span", "", "→ " + (e.toName || "персонаж")));
    top.append(head);
    if (e.toVer && getVersion(e.toVer)) top.append(el("span", "kind-badge", "версия: " + getVersion(e.toVer).label));

    if (e.status !== "approved") {
      top.append(el("span", "badge" + (e.status === "rejected" ? " red" : ""),
        e.status === "rejected" ? "не принято" : "ждёт ответа владельца"));
    }
    if (e.title) top.append(el("div", "kind-badge", e.title));
    box.append(top);

    box.append(el("div", "t-meta", fmt(e.createdAt) + " · " + (e.author || "") + (e.updatedAt ? " · изменено" : "")));
    box.append(richView(e.html).wrap);

    // что ответил владелец, если вернул
    if (e.status === "rejected" && e.reviewComment && sees) {
      box.append(el("div", "note", "Ответ " + (e.reviewedBy || "владельца") + ": " + e.reviewComment));
    }

    const mine = !!me.user && e.authorUid === me.user.uid && isOwner;
    if (isAdmin || mine) {
      box.append(entryActions({
        editHref: "edit/relation-edit.html?char=" + charId + "&id=" + e.id + (entryVer(e) ? "&v=" + entryVer(e) : ""),
        confirmText: "Удалить отношения насовсем? Вернуть их будет нельзя.",
        remove: () => deleteDoc(doc(db, "characters", charId, "relations", e.id)),
        backHref: "god.html?id=" + charId + "&tab=relations" + vq()
      }));
    }
    list.append(box);
  }
}
