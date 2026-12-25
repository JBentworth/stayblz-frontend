import assert from "node:assert/strict";
import { test } from "node:test";
import { blackTypeRows, dedupeRaceLabel, flagWord, hasBlackTypeCopy, mergeAbortSignals, uniqueRaceLabels } from "../src/claim-game/cardDisplay.ts";
import { parseEntry } from "../src/claim-game/parse.ts";

test("race-type lines drop repeated class names", () => {
  assert.equal(dedupeRaceLabel("CLAIMING / CLAIMING"), "CLAIMING");
  assert.equal(dedupeRaceLabel("Claiming | Claiming"), "Claiming");
  assert.deepEqual(uniqueRaceLabels("CLAIMING", "CLAIMING"), ["CLAIMING"]);
  assert.deepEqual(uniqueRaceLabels("Handicap", "Meadowlands Handicap"), ["Meadowlands Handicap"]);
  assert.deepEqual(uniqueRaceLabels("CLM", "Claiming"), ["CLM", "Claiming"]);
});

test("black-type flags parse from the Claim Game board payload", () => {
  const entry = parseEntry({
    id: "bt",
    horseName: "Flag Horse",
    claimingPrice: 12000,
    ownBlackType: true,
    ownBlackTypeText: "At 3: 1st Test S.",
    damBlackType: true,
    damBlackTypeText: "Dam won the Frizette S.",
    ownStakesWinner: true,
    ownStakesPlaced: true,
    damStakesWinner: false,
    damStakesPlaced: true,
  });
  assert.equal(entry?.ownStakesWinner, true);
  assert.equal(entry?.ownStakesPlaced, true);
  assert.equal(entry?.damStakesWinner, false);
  assert.equal(entry?.damStakesPlaced, true);
  assert.deepEqual(
    blackTypeRows(entry!).map((row) => [row.label, flagWord(row.value)]),
    [
      ["Own black type", "Yes"],
      ["Dam black type", "Yes"],
      ["Horse stakes winner", "Yes"],
      ["Horse stakes placed", "Yes"],
      ["Dam stakes winner", "No"],
      ["Dam stakes placed", "Yes"],
    ],
  );
  assert.equal(hasBlackTypeCopy(entry!), true);
});

test("unknown stakes flags stay blank instead of false", () => {
  const entry = parseEntry({
    id: "unknown",
    horseName: "Unknown Flag",
    claimingPrice: 8000,
    ownBlackType: false,
    damBlackType: false,
    ownStakesWinner: null,
    dam_stakes_placed: null,
  });
  assert.equal(entry?.ownStakesWinner, null);
  assert.equal(entry?.damStakesPlaced, null);
  assert.equal(flagWord(entry!.ownStakesWinner), "—");
});

test("merged abort signals cancel when either source aborts", () => {
  const left = new AbortController();
  const right = new AbortController();
  const merged = mergeAbortSignals(left.signal, right.signal);
  assert.equal(merged.aborted, false);
  right.abort();
  assert.equal(merged.aborted, true);

  const already = new AbortController();
  already.abort();
  assert.equal(mergeAbortSignals(already.signal, new AbortController().signal).aborted, true);
});
