import assert from "node:assert/strict";
import test from "node:test";
import { breedLabel, formatRaceMargin, horseNameWithoutMargin, resultsDayHeading, resultsDayPill, spaceFootnoteTokens, uniqueResultDays, winnerStripText } from "../src/components/stayblz-data/resultsFormat.ts";

test("result day labels name Today, Yesterday, and earlier weekdays", () => {
  assert.equal(resultsDayHeading("2026-12-21", "2026-12-21"), "Today");
  assert.equal(resultsDayHeading("2026-12-20", "2026-12-21"), "Yesterday");
  assert.equal(resultsDayHeading("2026-12-19", "2026-12-21"), "Sat, Dec 19");
  assert.equal(resultsDayPill("2026-12-19", "2026-12-21"), "Sat Dec 19");
  assert.equal(resultsDayPill("2026-12-20T00:00:00.000Z", "2026-12-21"), "Yesterday");
});

test("the results day strip keeps one pill per calendar day", () => {
  const days = uniqueResultDays([
    { date: "2026-12-21", trackCount: 1, raceCount: 1, tracks: [] },
    { date: "2026-12-20", trackCount: 1, raceCount: 1, tracks: [] },
    { date: "2026-12-20T05:00:00.000Z", trackCount: 1, raceCount: 1, tracks: [] },
    { date: "2026-12-19", trackCount: 1, raceCount: 1, tracks: [] },
  ]);
  assert.deepEqual(
    days.map((day) => resultsDayPill(day.date, "2026-12-21")),
    ["Today", "Yesterday", "Sat Dec 19"],
  );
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

test("chart footnotes gain a space at glued tokens and horse names stay whole", () => {
  assert.equal(spaceFootnoteTokens("StartGood"), "Start Good");
  assert.equal(spaceFootnoteTokens("ButROCKTHESTARS"), "But ROCKTHESTARS");
  assert.equal(spaceFootnoteTokens("slowStartGood inside, then ButROCKTHESTARS."), "slow Start Good inside, then But ROCKTHESTARS.");
  assert.equal(spaceFootnoteTokens("ROCKTHESTARS"), "ROCKTHESTARS");
  assert.equal(spaceFootnoteTokens("ITM"), "ITM");
  assert.equal(spaceFootnoteTokens("McKay"), "McKay");
  assert.equal(spaceFootnoteTokens("MacKay"), "MacKay");
  assert.equal(spaceFootnoteTokens("Winner rated kindly, then drew off."), "Winner rated kindly, then drew off.");
});

test("a margin already glued to the horse name is not repeated beside that name", () => {
  assert.equal(horseNameWithoutMargin("Red State by ¾", "by ¾"), "Red State");
  assert.equal(horseNameWithoutMargin("Bourbon Madness", "by ¾"), "Bourbon Madness");
  assert.equal(horseNameWithoutMargin("ROCKTHESTARS", "1.0"), "ROCKTHESTARS");
});

test("raw chart margins become nose, head, neck, or lengths", () => {
  assert.equal(formatRaceMargin("by no"), "nose");
  assert.equal(formatRaceMargin("-no"), "nose");
  assert.equal(formatRaceMargin("hd"), "head");
  assert.equal(formatRaceMargin("nk"), "neck");
  assert.equal(formatRaceMargin("by ¾"), "by ¾");
  assert.equal(formatRaceMargin("1.5"), "1.5");
});
