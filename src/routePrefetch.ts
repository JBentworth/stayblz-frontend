/**
 * Start a route chunk as soon as the member is likely to open it: sidebar hover/focus,
 * and a short idle pass over the top-level nav after the first screen is up.
 */
type Preload = () => void;

const routes: { test: (path: string) => boolean; preload: Preload }[] = [];
const warmed = new Set<string>();

export function registerRoutePrefetch(test: (path: string) => boolean, preload: Preload) {
  routes.push({ test, preload });
}

function pathOf(href: string): string {
  try {
    const url = new URL(href, typeof window === "undefined" ? "http://stayblz.local" : window.location.origin);
    return url.pathname;
  } catch {
    return href.split("?")[0] || href;
  }
}

export function prefetchPath(href: string) {
  const path = pathOf(href);
  if (!path.startsWith("/")) return;
  for (const route of routes) {
    if (!route.test(path)) continue;
    if (warmed.has(path)) return;
    warmed.add(path);
    route.preload();
    return;
  }
}

const NAV_PATHS = ["/stayblz-data", "/community", "/messages", "/stallions", "/auctions", "/tv", "/paddock", "/marketplace", "/account/horses", "/nominations", "/challenge", "/my-racing", "/tasks"];

let idleStarted = false;
/** Fetch the slow top-level nav chunks while the device is idle. Skipped on data-saver and in development. */
export function prefetchNavChunks() {
  if (idleStarted || typeof window === "undefined") return;
  idleStarted = true;
  if (import.meta.env.DEV) return;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType ?? "")) return;
  const idle: (run: () => void) => void =
    "requestIdleCallback" in window ? (run) => window.requestIdleCallback(run, { timeout: 1800 }) : (run) => window.setTimeout(run, 120);
  let next = 0;
  const step = () => {
    if (next >= NAV_PATHS.length) return;
    prefetchPath(NAV_PATHS[next++]);
    idle(step);
  };
  window.setTimeout(() => idle(step), 1600);
}

let bound = false;
/** Hover, focus, or pointer-down on an in-app link starts that route's download. */
export function bindRoutePrefetch() {
  if (bound || typeof document === "undefined") return;
  bound = true;
  const intent = (event: Event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest("a[href]");
    if (!(link instanceof HTMLAnchorElement)) return;
    if (link.origin !== window.location.origin) return;
    prefetchPath(link.pathname + link.search);
  };
  document.addEventListener("pointerover", intent, { passive: true });
  document.addEventListener("focusin", intent);
  document.addEventListener("pointerdown", intent, { passive: true });
}
