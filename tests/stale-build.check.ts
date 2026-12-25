import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  appUpdate,
  armAppUpdateNotice,
  dismissAppUpdate,
  markAppUpdateAvailable,
  resetAppUpdateForTests,
} from "../src/appUpdate.ts";
import { deployedBuildChanged, reloadAppForUpdate, reloadForUpdate } from "../src/staleBuild.ts";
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
  Object.defineProperty(globalThis, "sessionStorage", { value: session, configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: { onLine: options.online !== false },
    configurable: true,
  });
  Object.defineProperty(globalThis, "window", {
    value: {
      location: {
        reload: () => {
          reloads += 1;
        },
      },
    },
    configurable: true,
  });
  resetAppUpdateForTests();
  return {
    session,
    reloads: () => reloads,
  };
}

const sourceWorker = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

test("a stale build reloads once per tab and never loops", async () => {
  const browser = installBrowser();
  assert.equal(reloadForUpdate(), true);
  assert.equal(browser.reloads(), 1);
  assert.equal(browser.session.getItem("stayblz.skipServiceWorkerReload"), "1");
  assert.equal(reloadForUpdate(), false);
  assert.equal(browser.reloads(), 1);
});

test("a stale build does not reload while offline", async () => {
  const browser = installBrowser({ online: false });
  assert.equal(reloadForUpdate(), false);
  assert.equal(browser.reloads(), 0);
});

test("the outdated-screen Reload still refreshes after the automatic recovery reload", async () => {
  const browser = installBrowser();
  assert.equal(reloadForUpdate(), true);
  assert.equal(browser.reloads(), 1);
  assert.equal(reloadForUpdate(), false);
  await reloadAppForUpdate();
  assert.equal(browser.reloads(), 2);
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
