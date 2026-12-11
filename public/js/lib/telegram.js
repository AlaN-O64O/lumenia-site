// Telegram-юзернейм участника: профиль и страница вступления.

// Из «@name», «https://t.me/name» и т.п. оставляем только юзернейм
export function cleanTelegram(v) {
  return (v || "").trim()
    .replace(/^https?:\/\/(www\.)?t\.me\//i, "")
    .replace(/^@/, "")
    .replace(/[/?#].*$/, "");
}

// Правильный юзернейм: 5–32 символа, латиница, цифры и подчёркивание (так же проверяют правила базы)
export const TG_OK = /^[A-Za-z0-9_]{5,32}$/;
