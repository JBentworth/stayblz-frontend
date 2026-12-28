/**
 * Installable app (PWA). The service worker only keeps the app shell and built files for
 * fast starts and an offline "you're offline" screen; it never caches /api/ data, so racing
 * records and private data are always fresh from the server.
 * Only registered in production builds (dev and tests run without it).
 */
import { markAppUpdateAvailable } from "./appUpdate";
import { isNativeStayblzApp } from "./lib/native-app";
import { deployedBuildChanged, readDeployedBuildId, updateReloadPending } from "./staleBuild";

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  // A new worker taking over is not itself a new build. iPhone PWAs fire controllerchange
  // after Reload even when this tab already has the live app, which used to reopen the notice.
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (updateReloadPending()) return;
    void (async () => {
      if (!(await deployedBuildChanged())) return;
      markAppUpdateAvailable(await readDeployedBuildId());
    })();
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* The site still works without it. */
    });
  });
}

/** True when opened from the home screen, or inside a native Stayblz store app. */
export function isInstalledApp() {
  return (
    isNativeStayblzApp() ||
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
