// Вкладки «Анкета / Лор / Отношения / Доп. сведения»: переключаются кнопками и свайпом.
import { $ } from "../../lib/dom.js";

export function initTabs() {
  const tabs = [...document.querySelectorAll(".tab")];
  const pager = $("pager");
  const panels = [...pager.children];
  let active = 0;

  const fitHeight = () => { pager.style.height = panels[active].offsetHeight + "px"; };
  function setActive(i) {
    active = i;
    tabs.forEach((b, j) => b.classList.toggle("active", j === i));
    tabs[i].scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    fitHeight();
  }

  tabs.forEach((b, i) => {
    b.onclick = () => pager.scrollTo({ left: i * pager.clientWidth, behavior: "smooth" });
  });
  pager.addEventListener("scroll", () => {
    const i = Math.round(pager.scrollLeft / pager.clientWidth);
    if (i !== active && panels[i]) setActive(i);
  });

  const ro = new ResizeObserver(fitHeight);
  panels.forEach((p) => ro.observe(p));
  fitHeight();

  // открыть сразу нужную вкладку (после добавления или удаления записи)
  const TAB_INDEX = { lore: 1, relations: 2, extra: 3 };
  const want = TAB_INDEX[new URLSearchParams(location.search).get("tab")];
  if (want) pager.scrollLeft = pager.clientWidth * want;
}
