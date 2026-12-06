// Редактор анкет и записей (Quill). Раньше этот блок был скопирован в 7 страниц.
// Quill и DOMPurify подключаются на странице тегами <script> (CDN), здесь используются как глобальные.
import { FONTS } from "./fonts.js";
import { pickFiles, uploadImage } from "./cloudinary.js";
import { cleanHtml } from "./sanitize.js";

let fontsRegistered = false;

// Создаёт редактор в элементе selector. setStatus(text) показывает ход загрузки картинки.
export function createAnketaEditor(selector, setStatus = () => {}) {
  if (!fontsRegistered) {
    const Font = Quill.import("formats/font");
    Font.whitelist = FONTS.map((f) => f.id);
    Quill.register(Font, true);
    fontsRegistered = true;
  }

  const quill = new Quill(selector, {
    theme: "snow",
    modules: {
      toolbar: {
        container: [
          [{ font: [false, ...FONTS.map((f) => f.id)] }, { size: ["small", false, "large", "huge"] }],
          ["bold", "italic", "underline", "strike"],
          [{ color: [] }, { background: [] }],
          [{ header: [1, 2, 3, false] }, "blockquote"],
          [{ list: "ordered" }, { list: "bullet" }, { align: [] }],
          ["link", "image"],
          ["clean"]
        ],
        handlers: {
          // Кнопка картинки: выбрать файл, загрузить и вставить в текст
          image: async () => {
            const range = quill.getSelection(true);
            const [file] = await pickFiles(false);
            if (!file) return;
            setStatus("Загружаю картинку…");
            try {
              const url = await uploadImage(file, "art");
              quill.insertEmbed(range.index, "image", url, "user");
              setStatus("Готово ✓");
            } catch (e) {
              setStatus("Ошибка загрузки: " + e.message);
            }
          }
        }
      }
    }
  });
  return quill;
}

// Положить в редактор готовый HTML. Чужой текст (из базы) чистим; свою заготовку (trusted) вставляем как есть.
export function setEditorHtml(quill, html, trusted = false) {
  quill.clipboard.dangerouslyPasteHTML(trusted ? html : cleanHtml(html));
}

// Достать из редактора { empty, html }. Пустой — это ни текста, ни картинок.
export function readEditor(quill) {
  const empty = quill.getText().trim() === "" && !quill.root.querySelector("img");
  return { empty, html: empty ? "" : cleanHtml(quill.root.innerHTML) };
}
