// «5 мин назад», «вчера»… Для точной даты используй fmt из lib/dom.js (она идёт в подсказку).
export function timeAgo(ts) {
  if (!ts || !ts.toDate) return "только что";
  const s = Math.max(0, Math.floor((Date.now() - ts.toDate().getTime()) / 1000));
  if (s < 60) return "только что";
  if (s < 3600) return Math.floor(s / 60) + " мин назад";
  if (s < 86400) return Math.floor(s / 3600) + " ч назад";
  if (s < 7 * 86400) return Math.floor(s / 86400) + " дн назад";
  return ts.toDate().toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}
