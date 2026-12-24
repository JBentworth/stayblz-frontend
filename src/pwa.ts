/**
 * Installable app (PWA). The service worker only keeps the app shell and built files for
 * fast starts and an offline "you're offline" screen; it never caches /api/ data, so racing
 * records and private data are always fresh from the server.
 * Only registered in production builds (dev and tests run without it).
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  // A worker was already running: when a new one takes over, load the page again so the open
  // tab picks up the new files instead of keeping the previous dashboard and photo rules.
  if (navigator.serviceWorker.controller) {
    let reloading = false;
    // A stale-build reload already fetched this release; don't refresh again when its worker takes over.
    let skipTakeoverReload = false;
    try {
      skipTakeoverReload = sessionStorage.getItem("stayblz.skipServiceWorkerReload") === "1";
      sessionStorage.removeItem("stayblz.skipServiceWorkerReload");
    } catch {
      skipTakeoverReload = false;
    }
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloading) return;
      if (skipTakeoverReload) {
        skipTakeoverReload = false;
        return;
      }
      reloading = true;
      window.location.reload();
    });
  }
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* The site still works without it. */
    });
  });
}

/** True when opened from the home screen (no browser bar, so no browser Back button). */
export function isInstalledApp() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
