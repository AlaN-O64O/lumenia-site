// Людские обличия: characters/{id}.human = { name, title, quote, avatar, arts, anketa }
export const HUMAN_FIELDS = [
  ["name", "Имя в людском мире", "input"],
  ["title", "Кто это среди людей (профессия, возраст, прозвище…)", "input"],
  ["quote", "Цитата", "input"],
  ["avatar", "Аватарка (ссылка или кнопка загрузки)", "input"],
  ["arts", "Арты (ссылки, каждая с новой строки, или кнопка загрузки)", "area"]
];

const filled = (v) => !!v && Object.values(v).some((x) => typeof x === "string" && x.trim());
export const hasHuman = (c) => filled(c.human);

// Поля людского обличия (нет имени — берём имя бога). Аватарку и арты бога НЕ подставляем.
export function humanOf(c) {
  const h = c.human || {};
  return {
    name: h.name || c.name || "", title: h.title || "", quote: h.quote || "",
    avatar: h.avatar || "", arts: h.arts || "", anketa: h.anketa || ""
  };
}

// Правят админы и владельцы этого персонажа
export const canEditHuman = (me, c) =>
  !!me && (me.isAdmin || !!(me.isMember && c && (c.ownerUids || []).includes(me.user.uid)));