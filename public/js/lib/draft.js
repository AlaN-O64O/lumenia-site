// Черновики форм: пока человек пишет, текст сам сохраняется в этом браузере (localStorage).
// Закрыл вкладку, обновил страницу, сел свет — при следующем открытии формы черновик вернётся.
// В базу ничего не пишется (бережём лимиты Spark), поэтому черновик виден только на этом устройстве.
//
// Как подключить к форме (после того как поля и редактор заполнены данными из базы):
//   const draft = startDraft({ key: "lore:" + charId, uid: me.user.uid, quill, ids: ["title"], after: $("heading") });
//   ...после удачного сохранения: draft.clear();
//
// key   — какая это форма и какая запись (у каждой записи свой черновик)
// ids   — id обычных полей (input, textarea, select, галочки); select'ы восстанавливаются по порядку
// extra — { get(), set(v) } для данных не из полей (например, обложка новости); после их смены звать draft.changed()
// after — элемент, под которым показать плашку «Восстановлен черновик»
// Черновик хранится как Delta — родной формат Quill (JSON со списком «текст + оформление»): обратно он
// вставляется через setContents, без HTML, поэтому чужой код в него не пролезет.

const PREFIX = "lum_draft:";
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;   // черновики старше 30 дней удаляются сами

// Убрать протухшие черновики (вызывается при каждом открытии формы, это дёшево)
function sweep() {
  try {
    const now = Date.now();
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(PREFIX)) continue;
      let t = 0;
      try { t = JSON.parse(localStorage.getItem(k)).t || 0; } catch (e) { /* битый — удалим */ }
      if (now - t > MAX_AGE) localStorage.removeItem(k);
    }
  } catch (e) { /* localStorage недоступен (приватный режим) — просто без черновиков */ }
}

const timeText = (t) => new Date(t).toLocaleString("ru-RU",
  { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

export function startDraft({ key, uid, quill = null, ids = [], extra = null, after = null }) {
  sweep();
  const storeKey = PREFIX + (uid || "anon") + ":" + key;   // у каждого аккаунта в браузере свои черновики
  const els = ids.map((id) => document.getElementById(id)).filter(Boolean);

  // Снимок формы: { f: {id: значение}, q: Delta, x: extra }
  const snap = () => {
    const f = {};
    for (const e of els) f[e.id] = e.type === "checkbox" ? e.checked : e.value;
    return { f, q: quill ? quill.getContents().ops : null, x: extra ? extra.get() : null };
  };
  const apply = (s) => {
    for (const e of els) {
      if (!(e.id in (s.f || {}))) continue;
      if (e.type === "checkbox") e.checked = !!s.f[e.id];
      else e.value = s.f[e.id];
      if (e.tagName === "SELECT") e.dispatchEvent(new Event("change"));   // чтобы зависимые списки перерисовались
    }
    if (quill && s.q) quill.setContents(s.q, "silent");
    if (extra && s.x) extra.set(s.x);
  };

  const original = snap();                 // как было до черновика — для кнопки «Сбросить»
  const originalJson = JSON.stringify(original);

  // Плашка под заголовком
  const note = document.createElement("div");
  note.className = "draft-note hidden";
  const noteText = document.createElement("span");
  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "ghost small";
  resetBtn.textContent = "Сбросить черновик";
  note.append(noteText, resetBtn);
  if (after) after.after(note);
  const showNote = (text) => { noteText.textContent = text; note.classList.remove("hidden"); };

  let stopped = false;
  let timer = 0;

  function save() {
    clearTimeout(timer);
    if (stopped) return;
    const now = snap();
    try {
      if (JSON.stringify(now) === originalJson) {          // вернули всё как было — черновик не нужен
        localStorage.removeItem(storeKey);
        note.classList.add("hidden");
        return;
      }
      const t = Date.now();
      localStorage.setItem(storeKey, JSON.stringify({ t, ...now }));
      showNote("Черновик сохранён в этом браузере · " + timeText(t));
    } catch (e) {
      showNote("Черновик не сохранился: в браузере кончилось место или он запрещает сохранять.");
    }
  }
  const changed = () => { clearTimeout(timer); timer = setTimeout(save, 700); };

  // Восстановить черновик, если он есть
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey) || "null");
    if (saved) {
      apply(saved);
      showNote("Восстановлен черновик от " + timeText(saved.t) + ".");
    }
  } catch (e) { /* битый черновик — игнорируем */ }

  resetBtn.onclick = () => {
    if (!confirm("Сбросить черновик? Форма вернётся к тому, что было до правок.")) return;
    apply(original);
    try { localStorage.removeItem(storeKey); } catch (e) { /* ничего */ }
    note.classList.add("hidden");
  };

  // Следим за изменениями
  const onText = (d, old, source) => { if (source !== "silent") changed(); };
  if (quill) quill.on("text-change", onText);
  for (const e of els) { e.addEventListener("input", changed); e.addEventListener("change", changed); }
  const flush = () => { if (timer) save(); };              // уходим со страницы — дописать сразу
  const onHide = () => { if (document.visibilityState === "hidden") flush(); };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", onHide);

  // Перестать следить (черновик остаётся). Нужно, если форма в окне открывается много раз.
  function stop() {
    flush();
    stopped = true;
    if (quill) quill.off("text-change", onText);
    for (const e of els) { e.removeEventListener("input", changed); e.removeEventListener("change", changed); }
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", onHide);
    note.remove();
  }

  // Запись сохранена в базу — черновик больше не нужен
  function clear() {
    stop();
    try { localStorage.removeItem(storeKey); } catch (e) { /* ничего */ }
  }

  return { changed, clear, stop };
}
