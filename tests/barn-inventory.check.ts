import assert from "node:assert/strict";
import test from "node:test";
import { inventoryItemsFrom } from "../src/barnInventoryParse.ts";

test("barn inventory reads the items list from GET /api/inventory", () => {
  const items = inventoryItemsFrom({
    items: [
      { id: "h1", horseName: "Fast Colt" },
      { id: "h2", horseName: "Night Owl" },
    ],
  });
  assert.equal(items.length, 2);
  assert.equal(items[0]?.horseName, "Fast Colt");
});

test("barn inventory does not treat a missing list as zero horses", () => {
  assert.throws(() => inventoryItemsFrom({}), /Invalid stable response/);
  assert.throws(() => inventoryItemsFrom({ items: null }), /Invalid stable response/);
});

test("barn inventory can fall back to a horses array", () => {
  assert.equal(inventoryItemsFrom({ horses: [{ id: "h1", horseName: "Fast Colt" }] }).length, 1);
});
