/** Highlight a page target after Anna or Stayblz AI navigates. Tokens match Barn Office walkthroughs. */

const TOKEN_SELECTORS: Record<string, string> = {
  settings: 'a[href="/workspace/billing/settings"], [data-ai-highlight="settings"]',
  inventory: 'a[href="/inventory"], [data-ai-highlight="inventory"]',
  clients: 'a[href="/workspace/billing/clients"], [data-ai-highlight="clients"]',
  charges: 'a[href="/workspace/billing/charges"], [data-ai-highlight="charges"]',
  invoices: 'a[href="/workspace/billing/invoices"], [data-ai-highlight="invoices"]',
  nominations: 'a[href="/nominations"], [data-ai-highlight="nominations"]',
  anna: ".ai-ask, [data-ai-highlight='anna']",
  billing: 'a[href="/workspace/billing"], [data-ai-highlight="billing"]',
  payouts: 'a[href="/workspace/billing/payouts"], [data-ai-highlight="payouts"]',
  statements: 'a[href="/workspace/billing/statements"], [data-ai-highlight="statements"]',
};

const HIGHLIGHT_CLASS = "ai-walk-highlight";
let clearTimer = 0;

function safeSelector(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  if (TOKEN_SELECTORS[raw]) return TOKEN_SELECTORS[raw];
  if (/^[#.\[]/.test(raw) && !/[<>]/.test(raw) && !raw.toLowerCase().includes("java" + "script:")) return raw;
  if (/^[a-z][a-z0-9_-]{0,40}$/i.test(raw)) return `[data-ai-highlight="${raw}"], #${raw}`;
  return null;
}

export function clearWalkthroughHighlight() {
  if (typeof document === "undefined") return;
  document.querySelectorAll(`.${HIGHLIGHT_CLASS}`).forEach((node) => node.classList.remove(HIGHLIGHT_CLASS));
  if (clearTimer) window.clearTimeout(clearTimer);
  clearTimer = 0;
}

export function highlightWalkthroughTarget(highlight: string | null | undefined) {
  if (!highlight || typeof document === "undefined") return false;
  const selector = safeSelector(highlight);
  if (!selector) return false;
  const node = document.querySelector(selector);
  if (!(node instanceof HTMLElement)) return false;
  clearWalkthroughHighlight();
  node.classList.add(HIGHLIGHT_CLASS);
  node.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
  clearTimer = window.setTimeout(() => clearWalkthroughHighlight(), 4200);
  return true;
}

export function scheduleWalkthroughHighlight(highlight: string | null | undefined) {
  if (!highlight) return;
  window.setTimeout(() => {
    if (!highlightWalkthroughTarget(highlight)) {
      window.setTimeout(() => highlightWalkthroughTarget(highlight), 280);
    }
  }, 80);
}
