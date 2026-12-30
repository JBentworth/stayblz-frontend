/**
 * Hide third-party or debug tabs that dock to the right edge of the viewport.
 * A clipped "AMPLI…" tab is not part of Stayblz; Amplitude and similar widgets
 * inject a vertical label that can overlap page cards.
 */
const AMPLI = /ampli(tude)?/i;
const SELECTOR = '[id*="amplitude" i], [class*="amplitude" i], [id^="ampli" i], [class*="ampli-" i], iframe[src*="amplitude" i]';

function labelOf(el: HTMLElement) {
  return `${el.id} ${typeof el.className === "string" ? el.className : ""} ${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("title") ?? ""} ${el.textContent ?? ""}`;
}

function isEdgeWidget(el: HTMLElement) {
  if (el.closest(".gx-shell, .gx-header, .gx-footer, .gx-tabbar, .ai-orb, .gx-drawer")) return false;
  if (el.matches(SELECTOR)) return true;
  const style = getComputedStyle(el);
  if (style.position !== "fixed" && style.position !== "sticky") return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 16) return false;
  const nearRight = rect.left >= window.innerWidth - 56 || rect.right >= window.innerWidth - 8;
  if (!nearRight) return false;
  return AMPLI.test(labelOf(el));
}

function hide(el: HTMLElement) {
  el.setAttribute("data-stayblz-hidden-widget", "edge");
  el.style.setProperty("display", "none", "important");
  el.style.setProperty("visibility", "hidden", "important");
  el.setAttribute("aria-hidden", "true");
}

function consider(node: Node) {
  if (!(node instanceof HTMLElement)) return;
  if (isEdgeWidget(node)) hide(node);
  for (const child of node.querySelectorAll<HTMLElement>(SELECTOR)) hide(child);
}

export function startEdgeWidgetWatch() {
  if (typeof document === "undefined") return;
  const scan = () => {
    for (const node of document.querySelectorAll<HTMLElement>(SELECTOR)) hide(node);
  };
  scan();
  const obs = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) consider(node);
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
}
