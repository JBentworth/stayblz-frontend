/** What one account leaves on a shared device must be gone before another account's pages draw. */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

class Store {
  private rows = new Map<string, string>();
  get length() {
    return this.rows.size;
  }
  key(i: number) {
    return [...this.rows.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.rows.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.rows.set(k, String(v));
  }
  removeItem(k: string) {
    this.rows.delete(k);
  }
  clear() {
    this.rows.clear();
  }
}
const local = new Store();
const session = new Store();
Object.assign(globalThis, { localStorage: local, sessionStorage: session });
const { claimAccountMemory, clearAccountMemory, onAccountChange } = await import("../src/accountMemory.ts");

let cleared = 0;
onAccountChange(() => cleared++);
beforeEach(() => {
  local.clear();
  session.clear();
  cleared = 0;
});

test("another account signing in never finds the last one's data", () => {
  claimAccountMemory("ann");
  session.setItem("stayblz.load.overview-horses", "[ann's horses]");
  session.setItem("stayblz.ai.stallion-match.v1", "{}");
  local.setItem("stayblz.signature", "data:image/png;base64,ann");
  local.setItem("stayblz.session.user", "{\"id\":\"ann\"}");
  local.setItem("stayblz.theme", "dark");
  cleared = 0;
  claimAccountMemory("ann");
  assert.equal(session.getItem("stayblz.load.overview-horses"), "[ann's horses]", "the same person keeps their data");
  assert.equal(cleared, 0);
  claimAccountMemory("bob");
  assert.equal(session.getItem("stayblz.load.overview-horses"), null);
  assert.equal(session.getItem("stayblz.ai.stallion-match.v1"), null);
  assert.equal(local.getItem("stayblz.signature"), null);
  assert.equal(local.getItem("stayblz.session.user"), null);
  assert.equal(local.getItem("stayblz.theme"), "dark", "device settings stay");
  assert.equal(cleared, 1, "data held in memory goes too");
});

test("logging out leaves nothing, and a guest's pending TV alert survives their first sign-in", () => {
  claimAccountMemory("ann");
  session.setItem("stayblz.load.overview-account", "{}");
  clearAccountMemory();
  assert.equal(session.length, 0);
  assert.equal(local.length, 0);
  session.setItem("stayblz.tv-alert-pending", "{\"kind\":\"any\"}");
  claimAccountMemory("bob");
  assert.equal(session.getItem("stayblz.tv-alert-pending"), "{\"kind\":\"any\"}");
});

test("the first visit after the update keeps scout rules but not a signature; a different person gets neither", () => {
  local.setItem("stayblz.claimGame.scoutRules", "{}");
  local.setItem("stayblz.signature", "data:image/png;base64,ann");
  claimAccountMemory("ann");
  assert.equal(local.getItem("stayblz.claimGame.scoutRules"), "{}");
  assert.equal(local.getItem("stayblz.signature"), null);
  claimAccountMemory("bob");
  assert.equal(local.getItem("stayblz.claimGame.scoutRules"), null);
});
