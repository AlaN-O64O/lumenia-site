// Автотема для версий из реестра, у которых нет своего css-файла (css: "own" не указан).
// Из palette собирается тот же набор правил, что в css/versions/fusion.css: цвета страницы, записей, строки и карточки в списке,
// вспышка при переключении, кнопка «Редактировать». Вставляется одним <style id="ver-theme"> в <head>.

const safe = (v) => typeof v === "string" && /^[#a-z0-9(),.\s%-]+$/i.test(v);
const mix = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

function themeCss(v) {
  const p = v.palette;
  const c = v.cls;
  const A = p.accent;
  const hover = p.hover || `color-mix(in srgb, ${p.panel} 80%, white 20%)`;
  return `
/* версия «${v.id}» (создано автоматически из реестра) */
body.${c}-page, .${c} {
  --bg: ${p.bg}; --panel: ${p.panel}; --panel-solid: ${p.panel}; --panel-hover: ${hover};
  --accent: ${A}; --on-accent: #fff; --text: ${p.text}; --muted: ${p.muted};
  --field: ${mix(p.bg, 75)}; --card-line: ${p.line}; color-scheme: dark;
}
.${c} { color: var(--text); }
body.${c}-page { background: radial-gradient(90% 55% at 50% 0%, ${p.glow} 0%, ${p.bg} 75%) fixed ${p.bg}; }
#page.${c} .t-entry, #page.${c} .x-card {
  background: linear-gradient(135deg, ${p.panel}, ${p.bg});
  box-shadow: inset 0 0 0 1px ${p.line}, inset 0 0 22px ${mix(A, 22)};
}
#page.${c} .pager > .panel:first-child {
  padding: 20px 22px; border-radius: var(--radius);
  background: radial-gradient(120% 100% at 50% 0%, ${p.glow}, ${p.bg});
  box-shadow: inset 0 0 0 1px ${p.line}, inset 0 0 26px ${mix(A, 25)};
}
#page.${c} .tabs { border-bottom-color: ${p.line}; }
#page.${c} h1 { text-shadow: 0 0 16px ${mix(A, 70)}; }
.god.${c} { background: linear-gradient(90deg, ${p.panel}, ${p.bg}); box-shadow: inset 0 0 0 1px ${p.line}, 0 0 20px ${mix(A, 30)}; }
.god-card.${c} { --line: ${p.line}; background: linear-gradient(180deg, ${p.panel}, ${p.bg}); box-shadow: 0 0 22px ${mix(A, 35)}; }
#flash.${c} { background: radial-gradient(circle at 50% 30%, ${mix(A, 55)}, transparent 70%); }
.btn-link.${v.editBtnClass} { background: color-mix(in srgb, ${A} 70%, black); color: #fff; }
.btn-link.${v.editBtnClass}:hover { background: ${A}; }
`;
}

export function installThemes(list) {
  const css = list
    .filter((v) => v.css !== "own" && v.palette)
    .filter((v) => {
      const ok = Object.values(v.palette).every(safe);
      if (!ok) console.error(`[версии] «${v.id}»: в palette есть недопустимые символы в цвете, тема не создана`);
      return ok;
    })
    .map(themeCss)
    .join("");
  if (!css || document.getElementById("ver-theme")) return;
  const style = document.createElement("style");
  style.id = "ver-theme";
  style.textContent = css;
  document.head.append(style);
}
