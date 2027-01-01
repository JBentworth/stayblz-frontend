import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hasMorningLine, runnersHaveMorningLine } from "../src/components/stayblz-data/runnerSheet.tsx";

test("SB-115: blank, null and dash placeholders are not a real morning line", () => {
  for (const value of [null, undefined, "", "   ", "-", "--", "—", " – ", "―"]) {
    assert.equal(hasMorningLine(value), false, JSON.stringify(value));
  }
  for (const value of ["5-2", "4/1", "EVS", "9-5", " 3-1 "]) {
    assert.equal(hasMorningLine(value), true, value);
  }
});

test("SB-115: M/L column shows when at least one runner has a morning line", () => {
  assert.equal(runnersHaveMorningLine([{ name: "A", morningLine: null }, { name: "B", morningLine: "5-2" }]), true);
  assert.equal(runnersHaveMorningLine([{ name: "A", ml_odds: "—" }, { name: "B", morning_line: "8/1" }]), true);
});

test("SB-115: M/L column hides when every runner's morning line is empty, null or a dash", () => {
  assert.equal(runnersHaveMorningLine([{ name: "A" }, { name: "B", morningLine: null }, { name: "C", morningLine: "—" }, { name: "D", mlOdds: "-" }, { name: "E", morningLine: "  " }]), false);
  assert.equal(runnersHaveMorningLine([]), false);
});

test("SB-115: Race Detail modal header no longer renders the wager-pool pills", () => {
  const dialog = readFileSync(new URL("../src/components/stayblz-data/formfavDialogs.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(dialog, /sd-ff-wager/);
  assert.doesNotMatch(dialog, /Wager menu/);
  assert.doesNotMatch(dialog, /raceWagers|wagerParts/);
});
