// After a new release, a tab opened earlier still asks for the old page files, which no longer exist, so a lazy page
// fails to load ("Failed to fetch dynamically imported module"). Reload once to pick up the new version instead of
// showing an error; the reload is skipped when offline, or when we already reloaded a moment ago (no loops).
// Preloaded chunks can also stay in memory after a deploy and open without throwing. Those tabs compare this
// build with the live /sw.js stamp on the next in-app navigation (sw.js is never cached) and reload once if it changed.

import { buildIdFromServiceWorker } from "./swVersion";

const BUILD = typeof __APP_BUILD__ === "string" ? __APP_BUILD__ : "local";
const KEY = `stayblz.reloadedForUpdate.${BUILD}`;

export function isStaleBuildError(error: unknown): boolean {
  const text = String((error as { message?: unknown } | null)?.message ?? error ?? "");
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading (CSS )?chunk [\w-]+ failed|ChunkLoadError/i.test(
    text,
  );
}

/** Reloads the page and returns true, unless offline or this build already reloaded in this tab. */
export function reloadForUpdate(): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  try {
    if (sessionStorage.getItem(KEY)) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
    // The reload itself fetches the new build; skip the extra refresh when the new worker takes over.
    sessionStorage.setItem("stayblz.skipServiceWorkerReload", "1");
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

/** Vite reports a failed page-file load here first. */
export function watchStaleBuild() {
  window.addEventListener("vite:preloadError", (event) => {
    if (reloadForUpdate()) event.preventDefault();
  });
}

async function readDeployedServiceWorker(): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch("/sw.js", { cache: "no-store", credentials: "same-origin", signal: controller.signal });
    if (!response.ok) throw new Error("sw.js unavailable");
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reloads once when the live service worker belongs to a different build.
 * Same build, offline, a failed read, or an unstamped worker leaves the tab alone.
 */
export async function reloadIfDeployedBuildChanged(
  runningBuild = BUILD,
  readWorker: () => Promise<string> = readDeployedServiceWorker,
): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  let source: string;
  try {
    source = await readWorker();
  } catch {
    return false;
  }
  const deployed = buildIdFromServiceWorker(source);
  if (!deployed || deployed === runningBuild) return false;
  return reloadForUpdate();
}

let watchingDeployedBuild = false;

/** Production tabs: check the live build when the route changes or the tab is shown again. */
export function watchDeployedBuild() {
  if (watchingDeployedBuild || typeof window === "undefined") return;
  if (typeof import.meta.env === "undefined" || !import.meta.env.PROD) return;
  watchingDeployedBuild = true;

  let pending = false;
  let again = false;
  const check = () => {
    if (pending) {
      again = true;
      return;
    }
    pending = true;
    void reloadIfDeployedBuildChanged().finally(() => {
      pending = false;
      if (again) {
        again = false;
        check();
      }
    });
  };

  window.addEventListener("popstate", check);
  window.addEventListener("pageshow", check);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check();
  });

  const wrap = (method: "pushState" | "replaceState") => {
    const original = history[method].bind(history);
    history[method] = ((...args: Parameters<History["pushState"]>) => {
      const result = original(...args);
      check();
      return result;
    }) as History["pushState"];
  };
  wrap("pushState");
  wrap("replaceState");
}
