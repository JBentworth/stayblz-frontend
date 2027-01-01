import assert from "node:assert/strict";
import { test } from "node:test";
import { stakesGradeFor } from "../src/claim-game/cardDisplay.ts";
import { stateCountsFor } from "../src/nominations/stakeWindow.ts";
import type { ClaimEntry } from "../src/claim-game/parse.ts";

test("nomination state counts include races with no state", () => {
  const counts = stateCountsFor([{ state: "KY" }, { state: "" }, { state: "KY" }, { state: "  " }]);
  const total = counts.reduce((sum, [, n]) => sum + n, 0);
  assert.equal(total, 4);
  assert.equal(counts.find(([state]) => state === "Other")?.[1], 2);
});

test("a stakes 3rd is Black-type placed, not a winner", () => {
  const entry = {
    ownBlackType: true,
    ownBlackTypeText: "3rd Hot Springs Stakes",
    ownStakesWinner: true,
    ownStakesPlaced: true,
    stakesWins: 0,
    stakesPlaced: 1,
    highestStakesGrade: "",
    stakesFinishNote: "",
    damBlackType: false,
    damBlackTypeText: "",
    firstDamText: "",
    damStakesWinner: null,
    damStakesPlaced: null,
  } as unknown as ClaimEntry;
  const grade = stakesGradeFor(entry);
  assert.ok(grade);
  assert.match(grade!.counts, /placed/i);
  assert.doesNotMatch(grade!.counts, /winner/i);
});
