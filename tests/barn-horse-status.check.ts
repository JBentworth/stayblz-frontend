import assert from "node:assert/strict";
import test from "node:test";
import {
  BARN_HORSE_STATUSES,
  barnStatusChoices,
  barnStatusTone,
  barnStatusesFromHorses,
  extraBarnStatusFilters,
  matchBarnStatus,
  matchesBarnStatusFilter,
  tidyBarnStatus,
} from "../src/inventory/barnHorseStatus.ts";

test("Breeding is a built-in barn status so a mare can be marked for Reproduction enroll", () => {
  assert.ok(BARN_HORSE_STATUSES.includes("Breeding"));
});

test("barn statuses trim, cap at 40 characters, and match without regard to case", () => {
  assert.equal(tidyBarnStatus("  Brood   mare  "), "Brood mare");
  assert.equal(tidyBarnStatus("x".repeat(50)).length, 40);
  assert.equal(matchBarnStatus(" breeding ", BARN_HORSE_STATUSES), "Breeding");
  assert.equal(matchBarnStatus("BROODMARE", ["Broodmare"]), "Broodmare");
  assert.equal(matchBarnStatus("  Layup  ", BARN_HORSE_STATUSES), "Layup");
});

test("barn status choices keep built-in labels, barn extras, and a stored custom status", () => {
  assert.deepEqual(barnStatusesFromHorses([{ status: "Active" }, { status: "broodmare" }, { status: "Broodmare" }]), ["broodmare"]);
  const choices = barnStatusChoices("Pasture", ["Broodmare"]);
  assert.deepEqual(choices.slice(0, 6), [...BARN_HORSE_STATUSES]);
  assert.ok(choices.includes("Broodmare"));
  assert.ok(choices.includes("Pasture"));
  assert.equal(choices.filter((status) => status.toLowerCase() === "breeding").length, 1);
});

test("horses page filters and badge tones treat custom statuses as their own group", () => {
  assert.equal(matchesBarnStatusFilter("Broodmare", "status:broodmare"), true);
  assert.equal(matchesBarnStatusFilter("Active", "retired"), false);
  assert.equal(matchesBarnStatusFilter("Retired", "retired"), true);
  assert.deepEqual(extraBarnStatusFilters([{ status: "Active" }, { status: "Broodmare" }, { status: "Retired" }]), [
    { id: "status:Broodmare", label: "Broodmare" },
  ]);
  assert.equal(barnStatusTone("Breeding"), "breeding");
  assert.equal(barnStatusTone("Broodmare"), "resting");
  assert.equal(barnStatusTone("Active"), "racing");
});
