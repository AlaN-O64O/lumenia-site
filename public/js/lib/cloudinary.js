// Загрузка картинок в Cloudinary. Эти два значения не секретные.
const CLOUD_NAME = "rlk41m7y";
const UPLOAD_PRESET = "lumenia_unsigned";

const MAX_MB = 10;

// Окно выбора файлов. Возвращает список файлов (пустой, если закрыли окно).
export function pickFiles(multiple = false) {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = multiple;
    input.onchange = () => resolve([...input.files]);
    input.oncancel = () => resolve([]);
    input.click();
  });
}

// kind: "avatar" (маленький квадрат) или "art" (большая картинка)
export async function uploadImage(file, kind = "art") {
  if (!file.type.startsWith("image/")) throw new Error("Это не картинка");
  if (file.size > MAX_MB * 1024 * 1024) throw new Error("Файл больше " + MAX_MB + " МБ");

  const form = new FormData();
  form.append("file", file);
  form.append("upload_preset", UPLOAD_PRESET);

  const res = await fetch(
    "https://api.cloudinary.com/v1_1/" + CLOUD_NAME + "/image/upload",
    { method: "POST", body: form }
  );
  const data = await res.json();
  if (!res.ok) throw new Error((data.error && data.error.message) || "Не удалось загрузить");

  // Сжатие и размер подставляются прямо в ссылку
  const transform = kind === "avatar"
    ? "f_auto,q_auto,c_fill,g_auto,w_256,h_256"
    : kind === "map"
      ? "f_auto,q_auto,c_limit,w_3500"
      : "f_auto,q_auto,c_limit,w_1600";
  return data.secure_url.replace("/upload/", "/upload/" + transform + "/");
}