import assert from "node:assert/strict";
import test from "node:test";
import { displayHorseName, isPlaceholderHorseName } from "../src/nominations/horseName.ts";

test("unnamed horses show Name pending and the details that exist", () => {
  assert.equal(isPlaceholderHorseName("Pending"), true);
  assert.equal(
    displayHorseName("Pending", { sire: "Tapit", dam: "Quiet Ribbon", color: "Bay", sex: "filly", foalYear: 2024 }),
    "Name pending · Unregistered · Tapit × Quiet Ribbon · Bay filly · 2024",
  );
  assert.equal(
    displayHorseName("Pending", { barnName: "Red", dam: "Quiet Ribbon" }),
    "Red · Name pending · Unregistered · Quiet Ribbon",
  );
  assert.equal(displayHorseName("Pending"), "Name pending · Unregistered");
  assert.equal(displayHorseName("Harbor Light", { dam: "Quiet Ribbon" }), "Harbor Light");
});
