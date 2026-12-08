// Простейший роутер на адресе: ?view=feed|chats|profile&char=ID (без хешей, кнопка «назад» работает).
const views = {};
const hooks = new Set();
let host = null;
let token = 0;
let cleanup = null;                  // раздел может вернуть функцию «прибраться за собой»

export function registerView(name, fn) { views[name] = fn; }
export function onRoute(fn) { hooks.add(fn); }

export function currentRoute() {
  const p = new URLSearchParams(location.search);
  const v = p.get("view");
  const params = {};
  p.forEach((val, k) => { if (k !== "view") params[k] = val; });
  return { view: views[v] ? v : "feed", params };
}

export function navigate(view, params = {}, replace = false) {
  const q = new URLSearchParams({ view, ...params });
  history[replace ? "replaceState" : "pushState"](null, "", "?" + q.toString());
  rerender();
}

// Перерисовать текущий раздел. Раздел получает (host, { params, isStale }):
// isStale() = true, если пока он грузился, пользователь ушёл в другой раздел (тогда результат выводить не надо).
export function rerender() {
  const { view, params } = currentRoute();
  const my = ++token;
  if (typeof cleanup === "function") cleanup();
  host.textContent = "";
  hooks.forEach((f) => f(view, params));
  cleanup = views[view](host, { params, isStale: () => my !== token });
}

export function startRouter(el) {
  host = el;
  window.addEventListener("popstate", rerender);
  rerender();
}
