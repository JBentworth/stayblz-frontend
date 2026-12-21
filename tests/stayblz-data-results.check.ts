import assert from "node:assert/strict";
import test from "node:test";
import { breedLabel, resultsDayHeading, resultsDayPill, winnerStripText } from "../src/components/stayblz-data/resultsFormat.ts";

test("result day labels name Today, Yesterday, and earlier weekdays", () => {
  assert.equal(resultsDayHeading("2026-12-21", "2026-12-21"), "Today");
  assert.equal(resultsDayHeading("2026-12-20", "2026-12-21"), "Yesterday");
  assert.equal(resultsDayHeading("2026-12-19", "2026-12-21"), "Sat, Dec 19");
  assert.equal(resultsDayPill("2026-12-19", "2026-12-21"), "Sat Dec 19");
});

test("winner strip joins compact labels and breed badges stay readable", () => {
  assert.equal(
    winnerStripText([
      { race: 1, horse: "Bourbon Madness", payout: "$4.06", label: "R1 Bourbon Madness $4.06" },
      { race: 2, horse: "Red State", payout: "$9.46", label: "R2 Red State $9.46" },
    ]),
    "R1 Bourbon Madness $4.06 · R2 Red State $9.46",
  );
  assert.equal(breedLabel("quarter horse", "gallops"), "Quarter Horse");
  assert.equal(breedLabel("standardbred", "harness"), "Harness");
});
