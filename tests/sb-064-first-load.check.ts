import assert from "node:assert/strict";
import test from "node:test";
import { loadPageModule, pageModule } from "../src/lazyPages";
import { isStaleBuildError } from "../src/staleBuild";
import { sheetHorseName } from "../src/alerts/alertPrompt";

test("a page module with no component is a failed download", () => {
  assert.throws(() => pageModule(undefined), /dynamically imported module/);
  assert.throws(() => pageModule({}), /dynamically imported module/);
  assert.equal(isStaleBuildError(new Error("Failed to fetch dynamically imported module: page export missing")), true);
});

test("a dropped page download is tried again before the page gives up", async () => {
  let calls = 0;
  const loaded = await loadPageModule(async () => {
    calls += 1;
    if (calls < 3) throw new Error("Failed to fetch dynamically imported module: /assets/Auctions.js");
    return { default: function Auctions() { return null; } };
  });
  assert.equal(calls, 3);
  assert.equal(typeof loaded.default, "function");
});

test("a horse name that is not text does not throw", () => {
  assert.equal(sheetHorseName(12 as unknown as string, "  Candy Ride  "), "Candy Ride");
});
