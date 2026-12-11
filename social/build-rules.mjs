// Вставляет правила соцсети (social/firestore.social.rules) в firestore.rules — между маркерами
// SOCIAL RULES START / END. После этого firestore.rules — полные, настоящие правила базы.
// Копия кладётся в social/_combined.rules (удобно вставлять целиком в консоль Firebase).
// Запуск из корня репозитория:  node social/build-rules.mjs
// Выложить: firebase deploy --only firestore:rules  (или вставить файл в консоль Firebase → Firestore → Правила)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mainPath = path.join(root, "firestore.rules");
const main = readFileSync(mainPath, "utf8");
const block = readFileSync(path.join(root, "social", "firestore.social.rules"), "utf8").trim();
const START = "// ===== SOCIAL RULES START =====";
const END = "// ===== SOCIAL RULES END =====";

let out;
const s = main.indexOf(START);
const e = main.indexOf(END);
if (s !== -1 && e > s) {
  // маркеры есть: заменяем всё между ними
  out = main.slice(0, s + START.length) + "\n" + block + "\n    " + main.slice(e);
} else {
  // маркеров нет: вставляем перед двумя последними закрывающими скобками
  const last = main.lastIndexOf("}");
  const prev = main.lastIndexOf("}", last - 1);
  out = main.slice(0, prev) + "\n    " + START + "\n" + block + "\n    " + END + "\n  " + main.slice(prev);
}
writeFileSync(mainPath, out);
writeFileSync(path.join(root, "social", "_combined.rules"), out);
console.log("Готово: firestore.rules и social/_combined.rules (" + out.length + " символов).");
