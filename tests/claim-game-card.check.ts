import assert from "node:assert/strict";
import { test } from "node:test";
import {
  blackTypeRows,
  commercialValueView,
  dedupeRaceLabel,
  factorRowsFor,
  flagWord,
  hasBlackTypeCopy,
  mergeAbortSignals,
  stakesGradeFor,
  studFeeLine,
  uniqueRaceLabels,
  watchOutsFor,
  whatsGoodFor,
} from "../src/claim-game/cardDisplay.ts";
import { parseEntry } from "../src/claim-game/parse.ts";
import { valueMeterFor } from "../src/claim-game/picks.ts";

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

test("stakes-placed text fills a missing placed flag", () => {
  const entry = parseEntry({
    id: "placed",
    horseName: "Placed Horse",
    claimingPrice: 62500,
    ownBlackType: true,
    ownBlackTypeText: "At 3: G3 Placed in the Honeybee S.",
    ownStakesWinner: null,
    ownStakesPlaced: null,
  });
  assert.equal(entry?.ownStakesPlaced, true);
  assert.equal(flagWord(entry!.ownStakesPlaced), "Yes");
  assert.equal(stakesGradeFor(entry!)?.highest, "G3");
});

test("pick card reads stud fee, overall score, factors, and callouts", () => {
  const entry = parseEntry({
    id: "value-1",
    horseName: "Lucky Heiress",
    sire: "Lookin At Lucky",
    dam: "Worldly Heiress",
    damSire: "Wildcat Heir",
    claimingPrice: 62500,
    sireStudFeeLabel: "$80,000",
    sireStudFeeCents: 8000000,
    sireStudFeeYear: 2027,
    sireFarmName: "Coolmore America",
    overallScore: 78,
    valueTier: 4,
    valueTierLabel: "Strong Value",
    commercialValueEstimate: {
      label: "$85K – $125K",
      lowUsd: 85000,
      highUsd: 125000,
      vsClaimPercent: 36,
      basis: "Recent claiming and auction comps",
    },
    valueFactors: [
      { id: "stallionFee", tone: "strong", value: "$80,000", note: "2027 fee on file" },
      { id: "raceRecord", tone: "good", value: "3-1-2-4" },
      { id: "salesHistory", tone: "neutral", value: "$45,000 yearling" },
      { id: "siblings", tone: "unavailable", value: "" },
      { id: "stakesWins", tone: "neutral", value: "0" },
      { id: "stakesPlaced", tone: "good", value: "G3 Placed" },
      { id: "winRatio", tone: "good", value: "10.7% (3-for-28)" },
      { id: "earningsPerStart", tone: "good", value: "$24.4K / start" },
    ],
    whatsGood: ["Stakes-placed this year", "Sire fee supports the tag"],
    whatsNotGood: ["Light recent form"],
    highestStakesGrade: "G3",
    stakesWins: 0,
    stakesPlaced: 1,
    ownBlackTypeText: "G3 Placed",
  });
  assert.ok(entry);
  assert.equal(studFeeLine(entry!), "2027 Stud Fee: $80,000 · Coolmore America");
  assert.equal(valueMeterFor(entry!)?.score, 78);
  assert.equal(valueMeterFor(entry!)?.line, "78 / 100");
  assert.equal(commercialValueView(entry!)?.label, "$85K – $125K");
  assert.match(commercialValueView(entry!)?.vsClaim ?? "", /\+36%/);
  const factors = factorRowsFor(entry!);
  assert.equal(factors.length, 8);
  assert.equal(factors[3]?.value, "Not on file (neutral)");
  assert.equal(factors[7]?.value, "$24.4K / start");
  assert.deepEqual(whatsGoodFor(entry!, []), ["Stakes-placed this year", "Sire fee supports the tag"]);
  assert.deepEqual(watchOutsFor(entry!, []), ["Light recent form"]);
});

test("older payloads omit stud fee and commercial value without inventing them", () => {
  const entry = parseEntry({
    id: "legacy-2",
    horseName: "Legacy Horse",
    claimingPrice: 10000,
    whyPills: ["Dam black type"],
    cautions: ["Long layoff"],
    relativeValueScore: 72,
    valueTier: 3,
    valueTierLabel: "Solid Value",
  });
  assert.equal(studFeeLine(entry!), "");
  assert.equal(commercialValueView(entry!), null);
  assert.deepEqual(whatsGoodFor(entry!, ["Dam black type"]), ["Dam black type"]);
  assert.deepEqual(watchOutsFor(entry!, []), ["Long layoff"]);
  assert.equal(factorRowsFor(entry!)[3]?.value, "Not on file (neutral)");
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
