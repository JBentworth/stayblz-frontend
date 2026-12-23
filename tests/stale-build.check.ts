import assert from "node:assert/strict";
import { test } from "node:test";

class Store {
  private rows = new Map<string, string>();
  getItem(k: string) {
    return this.rows.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.rows.set(k, String(v));
  }
}

test("a stale build reloads once per tab and never loops", async () => {
  const session = new Store();
  let reloads = 0;
  Object.defineProperty(globalThis, "sessionStorage", { value: session, configurable: true });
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
  const { reloadForUpdate } = await import("../src/staleBuild.ts");
  assert.equal(reloadForUpdate(), true);
  assert.equal(reloads, 1);
  assert.equal(reloadForUpdate(), false);
  assert.equal(reloads, 1);
});
