// After a new release, a tab opened earlier still asks for the old page files, which no longer exist, so a lazy page
// fails to load ("Failed to fetch dynamically imported module"). The first miss unregisters service workers, clears
// Cache Storage, revalidates failed chunks, and opens a cache-busted URL. A second miss shows the recovery screen.
// Open tabs also compare this build with the live /sw.js stamp (sw.js is never cached) and offer a Reload notice
// when a newer build is live, without interrupting the page.

import { armAppUpdateNotice, markAppUpdateAvailable, rememberReloadedUpdate } from "./appUpdate";
import { buildIdFromServiceWorker } from "./swVersion";

const BUILD = typeof __APP_BUILD__ === "string" ? __APP_BUILD__ : "local";
const KEY = `stayblz.reloadedForUpdate.${BUILD}`;
const SETTLE_MS = 8_000;
const INTERVAL_MS = 5 * 60_000;
/** Query flag used only for the update navigation so a cached index.html cannot come back. */
export const UPDATE_CACHE_BUST_PARAM = "v";
const LEGACY_CACHE_BUST_PARAM = "_sv";
const UPDATE_RELOAD_AT = "stayblz.updateReloadAt";
const UPDATE_RELOAD_GUARD_MS = 8_000;
const ACTIVATE_WAIT_MS = 1_500;
const CHUNK_RECOVERY_KEY = "stayblz.chunkRecovery";

type UpdateWatchTest = {
  runningBuild?: string;
  settleMs?: number;
  intervalMs?: number;
};

export function isStaleBuildError(error: unknown): boolean {
  const text = String((error as { message?: unknown } | null)?.message ?? error ?? "");
  // A missing page file sometimes resolves to an empty module. React then throws
  // "reading 'default'" or minified error #306 instead of the browser's chunk message.
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Loading (CSS )?chunk [\w-]+ failed|ChunkLoadError|Failed to load module script|Expected a JavaScript(?:-or-Wasm)? module script|reading 'default'|Minified React error #306|Element type is invalid/i.test(
    text,
  );
}

let activeLazyLoads = 0;

/** Marks a React.lazy page render as in flight so a chunk 404 can show the recovery screen. */
export function beginActiveLazyLoad() {
  activeLazyLoads += 1;
}

export function endActiveLazyLoad() {
  activeLazyLoads = Math.max(0, activeLazyLoads - 1);
}

export function activeLazyLoadPending() {
  return activeLazyLoads > 0;
}

/** Test-only: restore the idle lazy-load count between unit checks. */
export function resetActiveLazyLoadForTests() {
  activeLazyLoads = 0;
}

/** Background chunk 404: keep the current page and offer Reload on the update notice. */
export function noteBackgroundStaleChunk() {
  armAppUpdateNotice();
  markAppUpdateAvailable("", true);
}

function currentUrl(): URL | null {
  try {
    if (typeof window === "undefined" || !window.location?.href) return null;
    return new URL(window.location.href);
  } catch {
    return null;
  }
}

function cacheBustValue(url: URL) {
  const current = url.searchParams.get(UPDATE_CACHE_BUST_PARAM);
  if (current && /^\d+$/.test(current)) return current;
  return url.searchParams.get(LEGACY_CACHE_BUST_PARAM);
}

/** Drop the cache-busting query flag after the fresh document has loaded. */
export function stripUpdateCacheBustParam() {
  const url = currentUrl();
  if (!url || !cacheBustValue(url)) return;
  const current = url.searchParams.get(UPDATE_CACHE_BUST_PARAM);
  if (current && /^\d+$/.test(current)) url.searchParams.delete(UPDATE_CACHE_BUST_PARAM);
  url.searchParams.delete(LEGACY_CACHE_BUST_PARAM);
  const next = `${url.pathname}${url.search}${url.hash}` || "/";
  try {
    window.history.replaceState(window.history.state, "", next);
  } catch {
    /* The address bar can keep the flag if history is blocked. */
  }
}

function recentlyReloadedForUpdate() {
  try {
    const last = Number(sessionStorage.getItem(UPDATE_RELOAD_AT) || 0);
    return last > 0 && Date.now() - last < UPDATE_RELOAD_GUARD_MS;
  } catch {
    return false;
  }
}

/** True while this tab is in the short window after a user-initiated update reload. */
export function updateReloadPending() {
  return recentlyReloadedForUpdate();
}

function markUpdateReload() {
  try {
    sessionStorage.setItem("stayblz.skipServiceWorkerReload", "1");
    sessionStorage.setItem(UPDATE_RELOAD_AT, String(Date.now()));
  } catch {
    /* Reload anyway. */
  }
}

async function activateWaitingWorker() {
  const sw = typeof navigator !== "undefined" ? navigator.serviceWorker : undefined;
  if (!sw?.getRegistration) return;
  try {
    const registration = await sw.getRegistration();
    if (!registration) return;
    await registration.update().catch(() => undefined);
    const worker = registration.waiting || registration.installing;
    if (!worker) return;
    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        sw.removeEventListener("controllerchange", finish);
        resolve();
      };
      const timer = setTimeout(finish, ACTIVATE_WAIT_MS);
      sw.addEventListener("controllerchange", finish);
      try {
        worker.postMessage({ type: "SKIP_WAITING" });
      } catch {
        finish();
        return;
      }
      worker.addEventListener("statechange", () => {
        if (worker.state === "activated" || worker.state === "redundant") finish();
      });
    });
  } catch {
    /* Reload anyway: iPhone Safari sometimes never fires controllerchange. */
  }
}

async function clearAppCachesAndWorkers() {
  // Unregister every worker first so a controlling worker cannot rewrite Cache Storage
  // while Reload is clearing it. iOS Home Screen apps can otherwise keep a stale shell.
  try {
    const registrations = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
    await Promise.all(registrations.map((registration) => registration.unregister().catch(() => false)));
  } catch {
    /* Reload anyway. */
  }
  try {
    if (typeof caches !== "undefined") {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    /* Reload anyway. */
  }
}

function navigateFresh() {
  const url = currentUrl();
  if (!url) {
    window.location.reload();
    return;
  }
  url.searchParams.delete(LEGACY_CACHE_BUST_PARAM);
  url.searchParams.set(UPDATE_CACHE_BUST_PARAM, String(Date.now()));
  const next = url.toString();
  if (typeof window.location.replace === "function") window.location.replace(next);
  else window.location.href = next;
}

function failedAssetUrls(): string[] {
  const urls = new Set<string>();
  try {
    for (const entry of performance.getEntriesByType("resource") as PerformanceResourceTiming[]) {
      if (!entry.name.includes("/assets/")) continue;
      const status = entry.responseStatus;
      if (status === 404 || status === 0) urls.add(entry.name);
    }
  } catch {
    /* Resource timing is optional. */
  }
  return [...urls];
}

/** Replace a cached immutable 404 with the live file so the next document load can import it. */
async function revalidateFailedAssets() {
  const urls = failedAssetUrls();
  if (!urls.length) {
    try {
      await fetch("/index.html", { cache: "reload", credentials: "same-origin" });
    } catch {
      /* Reload anyway. */
    }
    return;
  }
  await Promise.all(
    urls.map((url) =>
      fetch(url, { cache: "reload", credentials: "same-origin" }).catch(() => null),
    ),
  );
}

function alreadyRecoveredFromChunkMiss() {
  try {
    return sessionStorage.getItem(CHUNK_RECOVERY_KEY) === "1" || !!sessionStorage.getItem(KEY);
  } catch {
    return false;
  }
}

function markChunkRecovery() {
  try {
    sessionStorage.setItem(CHUNK_RECOVERY_KEY, "1");
    sessionStorage.setItem(KEY, String(Date.now()));
    markUpdateReload();
  } catch {
    /* Reload anyway. */
  }
}

/** Reloads the page and returns true, unless offline or this tab already recovered once. */
export function reloadForUpdate(): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  if (alreadyRecoveredFromChunkMiss()) return false;
  markChunkRecovery();
  void reloadAppForUpdate();
  return true;
}

/**
 * User-initiated update reload. Always does a full document load, even after the automatic
 * once-per-tab recovery already ran. Unregisters every service worker, deletes every Cache
 * Storage entry, then navigates with a cache-busting query so a stale shell cannot keep
 * asking for hashed chunks that 404'd (SB-036).
 */
export async function reloadAppForUpdate(): Promise<void> {
  const url = currentUrl();
  const alreadyBusted = !!(url && cacheBustValue(url));
  if (alreadyBusted && recentlyReloadedForUpdate()) {
    // A second click while the first cache-bust navigation is still in flight must not loop.
    return;
  }
  const deployed = await readDeployedBuildId();
  rememberReloadedUpdate(deployed || "unknown");
  markUpdateReload();
  markChunkRecovery();
  await activateWaitingWorker();
  await clearAppCachesAndWorkers();
  await revalidateFailedAssets();
  navigateFresh();
}

/** True while a Barn Watch camera page is open, including the live grid. */
export function barnWatchPlaybackOpen(pathname = typeof window === "undefined" ? "" : window.location.pathname) {
  return /^\/workspace\/barn-watch(?:\/|$)/.test(pathname) || /^\/barn-watch\//.test(pathname) || pathname === "/tv/barn-watch";
}

async function failedAssetsStillMissing() {
  const urls = failedAssetUrls();
  if (!urls.length) return false;
  const results = await Promise.all(
    urls.map(async (url) => {
      try {
        const response = await fetch(url, { cache: "reload", credentials: "same-origin" });
        return response.status === 404;
      } catch {
        return false;
      }
    }),
  );
  return results.some(Boolean);
}

export async function recoverFromChunkMiss() {
  const persists = await failedAssetsStillMissing();
  if (!persists) return;
  if (barnWatchPlaybackOpen()) {
    noteBackgroundStaleChunk();
    return;
  }
  if (activeLazyLoadPending()) {
    reloadForUpdate();
    return;
  }
  if (!reloadForUpdate()) noteBackgroundStaleChunk();
}

/** Vite reports a failed page-file load here first. */
export function watchStaleBuild() {
  window.addEventListener("vite:preloadError", () => {
    // Leave the event uncancelled. Vite's preload helper resolves to undefined when
    // vite:preloadError is preventDefaulted, and React.lazy then throws a generic
    // "Cannot read properties of undefined (reading 'default')" instead of the stale-chunk error.
    void recoverFromChunkMiss();
  });
  window.addEventListener("unhandledrejection", (event) => {
    if (isStaleBuildError(event.reason)) void recoverFromChunkMiss();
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

function testWatch(): UpdateWatchTest | null {
  if (typeof import.meta.env === "undefined" || !import.meta.env.DEV || typeof window === "undefined") return null;
  return (window as Window & { __STAYBLZ_UPDATE_WATCH__?: UpdateWatchTest }).__STAYBLZ_UPDATE_WATCH__ ?? null;
}

function runningBuildId() {
  return testWatch()?.runningBuild || BUILD;
}

/**
 * True when the live service worker belongs to a different build.
 * Same build, local/dev, offline, a failed read, or an unstamped worker leaves the tab alone.
 */
export async function deployedBuildChanged(
  runningBuild = runningBuildId(),
  readWorker: () => Promise<string> = readDeployedServiceWorker,
): Promise<boolean> {
  if (!runningBuild || runningBuild === "local") return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  let source: string;
  try {
    source = await readWorker();
  } catch {
    return false;
  }
  const deployed = buildIdFromServiceWorker(source);
  if (!deployed || deployed === runningBuild) return false;
  return true;
}

/** Build id from the live worker, or "" when it cannot be read. */
export async function readDeployedBuildId(
  readWorker: () => Promise<string> = readDeployedServiceWorker,
): Promise<string> {
  try {
    return buildIdFromServiceWorker(await readWorker()) ?? "";
  } catch {
    return "";
  }
}

let watchingDeployedBuild = false;

/** Production tabs: look for a newer build after first load, then on focus, visibility, and a modest interval. */
export function watchDeployedBuild() {
  if (watchingDeployedBuild || typeof window === "undefined") return;
  const test = testWatch();
  const prod = typeof import.meta.env !== "undefined" && import.meta.env.PROD;
  if (!prod && !test) return;
  if (runningBuildId() === "local") return;
  watchingDeployedBuild = true;

  const settleMs = test?.settleMs ?? SETTLE_MS;
  const intervalMs = test?.intervalMs ?? INTERVAL_MS;
  let pending = false;
  let again = false;
  let settled = false;

  const check = () => {
    if (!settled) return;
    if (pending) {
      again = true;
      return;
    }
    pending = true;
    void (async () => {
      const newer = await deployedBuildChanged();
      if (!newer) return;
      markAppUpdateAvailable(await readDeployedBuildId());
    })().finally(() => {
      pending = false;
      if (again) {
        again = false;
        check();
      }
    });
  };

  const settle = () => {
    if (settled) return;
    settled = true;
    armAppUpdateNotice();
    check();
    window.setInterval(() => {
      if (document.visibilityState === "visible") check();
    }, intervalMs);
  };

  const startSettle = () => {
    window.setTimeout(settle, settleMs);
  };
  if (document.readyState === "complete") startSettle();
  else window.addEventListener("load", startSettle, { once: true });

  window.addEventListener("focus", check);
  window.addEventListener("pageshow", check);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check();
  });
}
