import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  appUpdate,
  armAppUpdateNotice,
  dismissAppUpdate,
  hideAppUpdateNotice,
  markAppUpdateAvailable,
  rememberReloadedUpdate,
  resetAppUpdateForTests,
} from "../src/appUpdate.ts";
import {
  activeLazyLoadPending,
  barnWatchPlaybackOpen,
  beginActiveLazyLoad,
  deployedBuildChanged,
  endActiveLazyLoad,
  isStaleBuildError,
  noteBackgroundStaleChunk,
  reloadAppForUpdate,
  reloadForUpdate,
  resetActiveLazyLoadForTests,
  stripUpdateCacheBustParam,
  UPDATE_CACHE_BUST_PARAM,
  watchStaleBuild,
} from "../src/staleBuild.ts";
import {
  buildIdFromServiceWorker,
  stampServiceWorkerVersion,
  stampedServiceWorkerVersion,
} from "../src/swVersion.ts";

class Store {
  private rows = new Map<string, string>();
  getItem(k: string) {
    return this.rows.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.rows.set(k, String(v));
  }
}

function installBrowser(options: { online?: boolean } = {}) {
  const session = new Store();
  let reloads = 0;
  let replaced = "";
  const listeners = new Map<string, Set<(event: Event) => void>>();
  const location = {
    href: "https://stayblz.test/dashboard?tab=overview",
    pathname: "/dashboard",
    search: "?tab=overview",
    hash: "",
    reload: () => {
      reloads += 1;
    },
    replace: (url: string) => {
      replaced = url;
      reloads += 1;
      location.href = url;
      const parsed = new URL(url);
      location.pathname = parsed.pathname;
      location.search = parsed.search;
      location.hash = parsed.hash;
    },
  };
  const history = {
    state: null as unknown,
    replaceState(_state: unknown, _title: string, url: string) {
      const parsed = new URL(url, "https://stayblz.test");
      location.pathname = parsed.pathname;
      location.search = parsed.search;
      location.hash = parsed.hash;
      location.href = parsed.toString();
    },
  };
  Object.defineProperty(globalThis, "sessionStorage", { value: session, configurable: true });
  Object.defineProperty(globalThis, "fetch", {
    value: async () => {
      throw new Error("offline");
    },
    configurable: true,
  });
  Object.defineProperty(globalThis, "performance", {
    value: {
      getEntriesByType: () => [],
    },
    configurable: true,
  });
  const deletedCaches: string[] = [];
  const unregistered: string[] = [];
  Object.defineProperty(globalThis, "navigator", {
    value: {
      onLine: options.online !== false,
      serviceWorker: {
        getRegistrations: async () => [
          {
            scope: "https://stayblz.test/",
            unregister: async () => {
              unregistered.push("https://stayblz.test/");
              return true;
            },
          },
          {
            scope: "https://stayblz.test/legacy/",
            unregister: async () => {
              unregistered.push("https://stayblz.test/legacy/");
              return true;
            },
          },
        ],
      },
    },
    configurable: true,
  });
  Object.defineProperty(globalThis, "caches", {
    value: {
      keys: async () => ["stayblz-v14-old", "workbox-precache", "other-app"],
      delete: async (key: string) => {
        deletedCaches.push(key);
        return true;
      },
    },
    configurable: true,
  });
  Object.defineProperty(globalThis, "window", {
    value: {
      location,
      history,
      addEventListener(type: string, listener: (event: Event) => void) {
        const set = listeners.get(type) ?? new Set();
        set.add(listener);
        listeners.set(type, set);
      },
      dispatchEvent(event: Event) {
        for (const listener of listeners.get(event.type) ?? []) listener(event);
        return !event.defaultPrevented;
      },
    },
    configurable: true,
  });
  resetAppUpdateForTests();
  resetActiveLazyLoadForTests();
  return {
    session,
    location,
    reloads: () => reloads,
    replaced: () => replaced,
    deletedCaches: () => deletedCaches,
    unregistered: () => unregistered,
  };
}

const sourceWorker = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

async function flushRecovery() {
  await new Promise((resolve) => setTimeout(resolve, 30));
}

function confirmMissingChunk() {
  Object.defineProperty(globalThis, "performance", {
    value: {
      getEntriesByType: () => [{ name: "https://stayblz.test/assets/brand-OLD.js", responseStatus: 404 }],
    },
    configurable: true,
  });
  Object.defineProperty(globalThis, "fetch", {
    value: async () => ({ ok: false, status: 404 }),
    configurable: true,
  });
}

test("a stale build reloads once per tab and never loops", async () => {
  const browser = installBrowser();
  assert.equal(reloadForUpdate(), true);
  await flushRecovery();
  assert.equal(browser.reloads(), 1);
  assert.equal(browser.session.getItem("stayblz.skipServiceWorkerReload"), "1");
  assert.equal(browser.session.getItem("stayblz.chunkRecovery"), "1");
  assert.equal(reloadForUpdate(), false);
  await flushRecovery();
  assert.equal(browser.reloads(), 1);
  const next = new URL(browser.replaced());
  assert.ok(next.searchParams.get(UPDATE_CACHE_BUST_PARAM));
});

test("a stale build does not reload while offline", async () => {
  const browser = installBrowser({ online: false });
  assert.equal(reloadForUpdate(), false);
  assert.equal(browser.reloads(), 0);
});

test("the outdated-screen Reload still refreshes after the automatic recovery reload", async () => {
  const browser = installBrowser();
  assert.equal(reloadForUpdate(), true);
  await flushRecovery();
  assert.equal(browser.reloads(), 1);
  assert.equal(reloadForUpdate(), false);
  stripUpdateCacheBustParam();
  await reloadAppForUpdate();
  assert.equal(browser.reloads(), 2);
  const next = new URL(browser.replaced());
  assert.equal(next.pathname, "/dashboard");
  assert.equal(next.searchParams.get("tab"), "overview");
  assert.ok(next.searchParams.get(UPDATE_CACHE_BUST_PARAM));
  assert.deepEqual(browser.unregistered(), [
    "https://stayblz.test/",
    "https://stayblz.test/legacy/",
    "https://stayblz.test/",
    "https://stayblz.test/legacy/",
  ]);
  assert.deepEqual(browser.deletedCaches(), [
    "stayblz-v14-old",
    "workbox-precache",
    "other-app",
    "stayblz-v14-old",
    "workbox-precache",
    "other-app",
  ]);
});

test("the service worker skips waiting on install and fetches navigations with no-store", () => {
  assert.match(sourceWorker, /self\.addEventListener\("install"[\s\S]*self\.skipWaiting\(\)/);
  assert.match(sourceWorker, /self\.clients\.claim\(\)/);
  assert.match(sourceWorker, /event\.data\.type === "SKIP_WAITING"/);
  assert.match(sourceWorker, /request\.mode === "navigate"[\s\S]*fetch\(request, \{ cache: "no-store" \}\)/);
  assert.doesNotMatch(sourceWorker, /cache\.put\("\/"/);
  assert.doesNotMatch(sourceWorker, /caches\.match\("\/"\)/);
  assert.doesNotMatch(sourceWorker, /SHELL = \["\/"/);
  assert.match(sourceWorker, /fetch\(request, \{ cache: "reload" \}\)/);
  assert.match(sourceWorker, /headers\.set\("Cache-Control", "no-store"\)/);
});

test("the cache-busting update flag is removed after reload and a second click does not loop", async () => {
  const browser = installBrowser();
  await reloadAppForUpdate();
  assert.equal(browser.reloads(), 1);
  stripUpdateCacheBustParam();
  assert.equal(new URL(browser.location.href).searchParams.has(UPDATE_CACHE_BUST_PARAM), false);
  assert.equal(browser.location.search.includes("tab=overview"), true);

  browser.location.href = `https://stayblz.test/dashboard?${UPDATE_CACHE_BUST_PARAM}=1`;
  browser.location.search = `?${UPDATE_CACHE_BUST_PARAM}=1`;
  await reloadAppForUpdate();
  assert.equal(browser.reloads(), 1);
});

test("the production worker stamp changes with the build id", () => {
  const first = stampServiceWorkerVersion(sourceWorker, "ae5ecdf");
  const second = stampServiceWorkerVersion(sourceWorker, "bbbbbbb");
  assert.equal(first.includes('const VERSION = "stayblz-v14"'), false);
  assert.equal(first.includes(`const VERSION = "${stampedServiceWorkerVersion("ae5ecdf")}"`), true);
  assert.equal(buildIdFromServiceWorker(first), "ae5ecdf");
  assert.equal(buildIdFromServiceWorker(second), "bbbbbbb");
  assert.notEqual(first, second);
  assert.equal(buildIdFromServiceWorker(sourceWorker), null);
  assert.equal(first.includes("VITE_"), false);
  assert.equal(first.includes("SUPABASE"), false);
});

test("a transient chunk miss does not reload when the file is back", async () => {
  const browser = installBrowser();
  Object.defineProperty(globalThis, "performance", {
    value: {
      getEntriesByType: () => [{ name: "https://stayblz.test/assets/brand-OLD.js", responseStatus: 0 }],
    },
    configurable: true,
  });
  Object.defineProperty(globalThis, "fetch", {
    value: async () => ({ ok: true, status: 200 }),
    configurable: true,
  });
  watchStaleBuild();
  window.dispatchEvent(new Event("vite:preloadError", { cancelable: true }));
  await flushRecovery();
  assert.equal(browser.reloads(), 0);
});

test("Barn Watch playback pages are treated as an open camera", () => {
  assert.equal(barnWatchPlaybackOpen("/workspace/barn-watch"), true);
  assert.equal(barnWatchPlaybackOpen("/workspace/barn-watch/cccccccc-cccc-4ccc-8ccc-cccccccccccc"), true);
  assert.equal(barnWatchPlaybackOpen("/dashboard"), false);
});

test("a newer deployed build is detected without reloading", async () => {
  const browser = installBrowser();
  const deployed = stampServiceWorkerVersion(sourceWorker, "bbbbbbb");
  assert.equal(await deployedBuildChanged("ae5ecdf", async () => deployed), true);
  assert.equal(browser.reloads(), 0);
});

test("the same deployed build is not treated as an update", async () => {
  const browser = installBrowser();
  const deployed = stampServiceWorkerVersion(sourceWorker, "ae5ecdf");
  assert.equal(await deployedBuildChanged("ae5ecdf", async () => deployed), false);
  assert.equal(browser.reloads(), 0);
});

test("a local build, failed read, or unstamped worker is not an update", async () => {
  const browser = installBrowser();
  const deployed = stampServiceWorkerVersion(sourceWorker, "bbbbbbb");
  assert.equal(await deployedBuildChanged("local", async () => deployed), false);
  assert.equal(
    await deployedBuildChanged("ae5ecdf", async () => {
      throw new Error("offline");
    }),
    false,
  );
  assert.equal(await deployedBuildChanged("ae5ecdf", async () => sourceWorker), false);
  assert.equal(await deployedBuildChanged("ae5ecdf", async () => "not a worker"), false);
  assert.equal(browser.reloads(), 0);
});

test("a newer deployed build is ignored while offline", async () => {
  const browser = installBrowser({ online: false });
  const deployed = stampServiceWorkerVersion(sourceWorker, "bbbbbbb");
  assert.equal(await deployedBuildChanged("ae5ecdf", async () => deployed), false);
  assert.equal(browser.reloads(), 0);
});

test("the update notice stays hidden until the first load settles", () => {
  installBrowser();
  markAppUpdateAvailable("bbbbbbb");
  assert.equal(appUpdate.get(), false);
  armAppUpdateNotice();
  assert.equal(appUpdate.get(), true);
});

test("stale chunk errors match browser and Vite module-load failures", () => {
  assert.equal(isStaleBuildError(new Error("Failed to fetch dynamically imported module: /assets/ClaimGamePage.js")), true);
  assert.equal(isStaleBuildError(new Error("Importing a module script failed.")), true);
  assert.equal(isStaleBuildError(new Error("Unable to preload CSS for /assets/ai.css")), true);
  assert.equal(isStaleBuildError(new Error("ChunkLoadError: Loading chunk 12 failed.")), true);
  assert.equal(
    isStaleBuildError(new Error('Failed to load module script: Expected a JavaScript module script but the server responded with a MIME type of "text/html".')),
    true,
  );
  assert.equal(isStaleBuildError(new Error("Cannot read properties of undefined (reading 'default')")), true);
  assert.equal(isStaleBuildError(new Error("Minified React error #306; visit https://reactjs.org/docs/error-decoder.html?invariant=306")), true);
  assert.equal(isStaleBuildError(new Error("network down")), false);
});

test("a background stale chunk shows the update notice and does not reload", () => {
  const browser = installBrowser();
  noteBackgroundStaleChunk();
  assert.equal(appUpdate.get(), true);
  assert.equal(browser.reloads(), 0);
});

test("a second background chunk miss still offers Reload after the automatic recovery", () => {
  const browser = installBrowser();
  rememberReloadedUpdate("unknown");
  noteBackgroundStaleChunk();
  assert.equal(appUpdate.get(), true);
  assert.equal(browser.reloads(), 0);
});

test("an unhandled stale chunk rejection recovers once", async () => {
  const browser = installBrowser();
  confirmMissingChunk();
  watchStaleBuild();
  window.dispatchEvent(new Event("unhandledrejection"));
  await flushRecovery();
  assert.equal(browser.reloads(), 0);
  const rejection = new Event("unhandledrejection");
  Object.defineProperty(rejection, "reason", {
    value: new Error("Failed to fetch dynamically imported module: /assets/brand-OLD.js"),
  });
  window.dispatchEvent(rejection);
  await flushRecovery();
  assert.equal(browser.reloads(), 1);
});

test("vite:preloadError is left uncancelled so the import can reject", async () => {
  const browser = installBrowser();
  confirmMissingChunk();
  watchStaleBuild();
  const event = new Event("vite:preloadError", { cancelable: true });
  window.dispatchEvent(event);
  assert.equal(event.defaultPrevented, false);
  await flushRecovery();
  assert.equal(browser.reloads(), 1);
});

test("vite:preloadError during an active lazy page recovers once and does not show the notice", async () => {
  const browser = installBrowser();
  confirmMissingChunk();
  watchStaleBuild();
  beginActiveLazyLoad();
  assert.equal(activeLazyLoadPending(), true);
  window.dispatchEvent(new Event("vite:preloadError", { cancelable: true }));
  assert.equal(appUpdate.get(), false);
  await flushRecovery();
  assert.equal(browser.reloads(), 1);
  endActiveLazyLoad();
  assert.equal(activeLazyLoadPending(), false);
});

test("hiding the notice for the recovery screen does not dismiss later builds", () => {
  installBrowser();
  armAppUpdateNotice();
  markAppUpdateAvailable("bbbbbbb");
  assert.equal(appUpdate.get(), true);
  hideAppUpdateNotice();
  assert.equal(appUpdate.get(), false);
  markAppUpdateAvailable("bbbbbbb");
  assert.equal(appUpdate.get(), true);
});

test("dismiss hides the notice for that build and a later build can show again", () => {
  const browser = installBrowser();
  armAppUpdateNotice();
  markAppUpdateAvailable("bbbbbbb");
  assert.equal(appUpdate.get(), true);
  dismissAppUpdate();
  assert.equal(appUpdate.get(), false);
  assert.equal(browser.session.getItem("stayblz.dismissedUpdate.bbbbbbb"), "1");
  markAppUpdateAvailable("bbbbbbb");
  assert.equal(appUpdate.get(), false);
  markAppUpdateAvailable("ccccccc");
  assert.equal(appUpdate.get(), true);
});

test("Reload records the live build so the same notice cannot come back in a loop", async () => {
  const browser = installBrowser();
  armAppUpdateNotice();
  rememberReloadedUpdate("bbbbbbb");
  markAppUpdateAvailable("bbbbbbb");
  assert.equal(appUpdate.get(), false);
  markAppUpdateAvailable("ccccccc");
  assert.equal(appUpdate.get(), true);
  hideAppUpdateNotice();
  await reloadAppForUpdate();
  assert.equal(browser.session.getItem("stayblz.reloadedUpdateBuild"), "unknown");
  armAppUpdateNotice();
  markAppUpdateAvailable("bbbbbbb");
  assert.equal(appUpdate.get(), false);
});
