import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { clearAccountMemory } from "../src/accountMemory.ts";
import {
  billingSetupVisitKey,
  peekVisit,
  rememberVisit,
  visitIsFresh,
  VISIT_FRESH_MS,
} from "../src/visitCache.ts";

beforeEach(() => {
  clearAccountMemory();
});

test("visit cache returns last-good data and marks a recent write fresh", () => {
  const key = billingSetupVisitKey("barn-a");
  assert.equal(peekVisit(key), undefined);
  rememberVisit(key, { merchant: { status: "active" } });
  assert.deepEqual(peekVisit(key), { merchant: { status: "active" } });
  assert.equal(visitIsFresh(key), true);
  rememberVisit(billingSetupVisitKey("barn-b"), { merchant: null });
  assert.deepEqual(peekVisit(billingSetupVisitKey("barn-a")), { merchant: { status: "active" } });
  assert.deepEqual(peekVisit(billingSetupVisitKey("barn-b")), { merchant: null });
});

test("visit cache is cleared when the signed-in account changes", () => {
  rememberVisit("inventory.barn-a", [{ id: "h1" }]);
  clearAccountMemory();
  assert.equal(peekVisit("inventory.barn-a"), undefined);
});

test("fresh window is short", () => {
  assert.equal(VISIT_FRESH_MS, 20_000);
});
