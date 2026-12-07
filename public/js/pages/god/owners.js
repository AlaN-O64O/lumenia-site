// Строка «Играет: …» под цитатой: аватарки и ники владельцев персонажа.
import { db } from "../../core/firebase.js";
import { doc, getDoc } from "../../core/sdk/firestore.js";
import { $, addRoleBadge } from "../../lib/dom.js";

export async function showOwners(uids) {
  if (!uids.length) return;
  const line = $("ownersLine");
  line.append("Играет: ");
  let any = false;
  for (const uid of uids) {
    let p = null;
    try {
      const s = await getDoc(doc(db, "profiles", uid));
      if (s.exists()) p = s.data();
    } catch (e) { /* не страшно */ }
    if (!p) continue;

    const a = document.createElement("a");
    a.className = "owner-chip";
    a.href = "profile.html?id=" + uid;

    const ava = document.createElement("span");
    ava.className = "owner-ava";
    if (p.avatar) {
      const img = document.createElement("img");
      img.src = p.avatar; img.alt = "";
      ava.append(img);
    } else {
      ava.textContent = (p.nick || "?")[0].toUpperCase();
    }

    addRoleBadge(ava, p.role);

    const name = document.createElement("span");
    name.textContent = p.nick || "?";

    a.append(ava, name);
    line.append(a);
    any = true;
  }
  if (any) line.classList.remove("hidden");
}
