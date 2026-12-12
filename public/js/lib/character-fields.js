// Короткие поля персонажа (имя, титул, цитата, аватарка, арты) с кнопками загрузки.
// Общие для редактора обычной анкеты (edit/god-edit.html) и редактора версий (edit/version-edit.html).
import { pickFiles, uploadImage } from "./cloudinary.js";

// Обычная анкета: [ключ в базе, подпись, "input" | "area"]
export const BASE_FIELDS = [
  ["name", "Имя", "input"],
  ["title", "Титул Бога", "input"],
  ["quote", "Цитата", "input"],
  ["avatar", "Аватарка (ссылка или кнопка загрузки)", "input"],
  ["arts", "Арты (ссылки, каждая с новой строки, или кнопка загрузки)", "area"]
];

// Рисует поля в target. Поле получает id = prefix + ключ (по нему страница потом читает значения).
export function buildFields({ fields, target, prefix, source = {}, setStatus }) {
  for (const [key, label, type] of fields) {
    const box = document.createElement("div");
    box.className = "form-field";
    const l = document.createElement("label");
    l.textContent = label;
    const input = document.createElement(type === "area" ? "textarea" : "input");
    input.id = prefix + key;
    input.value = source[key] || "";
    box.append(l, input);

    // Кнопки загрузки у аватарки и артов
    if (key === "avatar" || key === "arts") {
      const isArts = key === "arts";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ghost small";
      btn.textContent = isArts ? "Загрузить арты" : "Загрузить аватарку";
      btn.onclick = async () => {
        const files = await pickFiles(isArts);
        if (files.length === 0) return;
        setStatus("Загружаю…");
        try {
          const urls = [];
          for (const f of files) urls.push(await uploadImage(f, isArts ? "art" : "avatar"));
          input.value = isArts
            ? (input.value.trim() ? input.value.trim() + "\n" : "") + urls.join("\n")
            : urls[0];
          input.dispatchEvent(new Event("input"));   // чтобы черновик (lib/draft.js) заметил новую ссылку
          setStatus("Готово ✓ Не забудь нажать «Сохранить».");
        } catch (e) {
          setStatus("Ошибка загрузки: " + e.message);
        }
      };
      box.append(btn);
    }
    target.append(box);
  }
}

// Прочитать значения полей обратно: { name: "...", title: "...", ... }
export function readFields(fields, prefix) {
  const out = {};
  for (const [key] of fields) out[key] = document.getElementById(prefix + key).value.trim();
  return out;
}
