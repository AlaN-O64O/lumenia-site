// Склеивает firestore.rules и social/firestore.social.rules в social/_combined.rules.
// Запуск из корня репозитория:  node social/build-rules.mjs
// Результат вставляется целиком в консоль Firebase → Firestore → Правила → Опубликовать.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const main = readFileSync(path.join(root, "firestore.rules"), "utf8");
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
writeFileSync(path.join(root, "social", "_combined.rules"), out);
console.log("Готово: social/_combined.rules (" + out.length + " символов). Вставь его в консоль Firebase.");
