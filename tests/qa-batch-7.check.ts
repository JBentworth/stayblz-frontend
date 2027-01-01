import assert from "node:assert/strict";
import { test } from "node:test";
import { stakesGradeFor } from "../src/claim-game/cardDisplay.ts";
import { basisLabel, nextUpcomingPayment, paymentTitle } from "../src/nominations/format.ts";
import { stateCountsFor } from "../src/nominations/stakeWindow.ts";
import type { ClaimEntry } from "../src/claim-game/parse.ts";

test("nomination state counts include races with no state", () => {
  const counts = stateCountsFor([{ state: "KY" }, { state: "" }, { state: "KY" }, { state: "  " }]);
  const total = counts.reduce((sum, [, n]) => sum + n, 0);
  assert.equal(total, 4);
  assert.equal(counts.find(([state]) => state === "Other")?.[1], 2);
});

test("nomination payment titles do not repeat the date and amount", () => {
  assert.equal(paymentTitle("October 1, 2026 - $600", "original_nomination"), "Original nomination");
  assert.equal(paymentTitle("Sustaining payment", "sustaining"), "Sustaining payment");
  assert.equal(basisLabel("unknown"), "");
  assert.equal(basisLabel("postmark"), "Postmark");
  const next = nextUpcomingPayment(
    [
      { dueOn: "2026-10-01", paymentKind: "original_nomination", label: "October 1, 2026 - $600" },
      { dueOn: "2027-02-01", paymentKind: "sustaining", label: "February 1, 2027 - $600" },
    ],
    "2027-01-01",
  );
  assert.equal(next?.paymentKind, "sustaining");
  assert.equal(next?.dueOn, "2027-02-01");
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
