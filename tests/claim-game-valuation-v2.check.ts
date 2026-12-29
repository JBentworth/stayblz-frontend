import assert from "node:assert/strict";
import { test } from "node:test";
import { commercialValueView, signedClaimPercent } from "../src/claim-game/cardDisplay.ts";
import { parseEntry } from "../src/claim-game/parse.ts";
import {
  claimGameGradeView,
  clampAgeRunwayPoints,
  computeAgeAndRunway,
  formatAgeRunwayPoints,
} from "../src/lib/claimGameGrades.ts";

test("top-level record and careerStarts populate Race Record", () => {
  const top = parseEntry({
    id: "top-record",
    horseName: "Top Record Filly",
    claimingPrice: 20000,
    stayblzScore: 74,
    record: "12 sts: 4-3-2",
    careerStarts: 12,
  });
  assert.equal(top?.recordLine, "12 sts: 4-3-2");
  assert.equal(top?.careerStarts, 12);
  const view = claimGameGradeView(top!);
  const race = view?.categories.find((row) => row.id === "raceRecord");
  assert.ok(race);
  assert.match(race?.detail ?? "", /12 sts: 4-3-2/);
  assert.doesNotMatch(view?.missingLine ?? "", /Race Record/);

  const nested = parseEntry({
    id: "nested-record",
    horseName: "Nested Record Filly",
    claimingPrice: 12500,
    stayblzScore: 70,
    value: { record: "9 sts: 2-1-3", careerStarts: 9 },
  });
  assert.equal(nested?.recordLine, "9 sts: 2-1-3");
  assert.equal(nested?.careerStarts, 9);

  const objectRecord = parseEntry({
    id: "object-record",
    horseName: "Object Record Filly",
    claimingPrice: 10000,
    stayblzScore: 68,
    record: { starts: 18, wins: 4, places: 3, shows: 2 },
  });
  assert.equal(objectRecord?.recordLine, "18 sts: 4-3-2");
  assert.equal(objectRecord?.careerStarts, 18);
});

test("Age & runway parses backend points and clamps to -12..+8", () => {
  const sent = parseEntry({
    id: "runway-sent",
    horseName: "Runway Filly",
    claimingPrice: 20000,
    stayblzScore: 76,
    age: 4,
    careerStarts: 12,
    record: "12 sts: 4-3-2",
    ageAndRunway: { points: 6, age: 4, careerStarts: 12, label: "Age & runway", summary: "4yo · 12 starts" },
  });
  assert.equal(sent?.ageAndRunway?.points, 6);
  assert.equal(sent?.ageAndRunway?.summary, "4yo · 12 starts");
  const view = claimGameGradeView(sent!);
  assert.equal(view?.ageAndRunway?.points, 6);
  assert.equal(formatAgeRunwayPoints(view!.ageAndRunway!.points), "+6 pts");

  const fromBreakdown = parseEntry({
    id: "runway-breakdown",
    horseName: "Breakdown Filly",
    claimingPrice: 12500,
    stayblzScore: 61,
    age: 7,
    careerStarts: 38,
    scoreBreakdown: {
      factors: [{ key: "age_runway", label: "Age & runway", points: -20, summary: "7yo · 38 starts" }],
    },
  });
  assert.equal(fromBreakdown?.ageAndRunway?.points, -12);
  assert.equal(formatAgeRunwayPoints(-7), "−7 pts");
  assert.equal(formatAgeRunwayPoints(0), "0 pts");
  assert.equal(clampAgeRunwayPoints(14), 8);
  assert.equal(clampAgeRunwayPoints(-18), -12);
});

test("client-side Age & runway fallback matches the backend rule and Pedigree & Sire does not double-count age", () => {
  assert.equal(computeAgeAndRunway(2, 3)?.points, 8);
  assert.equal(computeAgeAndRunway(3, 3)?.summary, "3yo · 3 starts · lightly raced");
  assert.equal(computeAgeAndRunway(4, 12)?.points, 2);
  assert.equal(computeAgeAndRunway(5, 12)?.points, 0);
  assert.equal(computeAgeAndRunway(6, 28)?.points, -7);
  assert.equal(computeAgeAndRunway(8, 50)?.points, -12);
  assert.equal(computeAgeAndRunway(4, 3)?.points, 6);

  const young = parseEntry({
    id: "ped-young",
    horseName: "Young Pedigree",
    claimingPrice: 10000,
    stayblzScore: 70,
    age: 4,
    sex: "F",
    sire: "Into Mischief",
    sireStudFeeCents: 2000000,
  });
  const older = parseEntry({
    id: "ped-older",
    horseName: "Older Pedigree",
    claimingPrice: 10000,
    stayblzScore: 70,
    age: 5,
    sex: "F",
    sire: "Into Mischief",
    sireStudFeeCents: 2000000,
  });
  const youngPed = claimGameGradeView(young!)?.categories.find((row) => row.id === "pedigreeSire");
  const olderPed = claimGameGradeView(older!)?.categories.find((row) => row.id === "pedigreeSire");
  assert.equal(youngPed?.score, olderPed?.score);
  assert.equal(claimGameGradeView(young!)?.ageAndRunway?.points, 2);
  assert.equal(claimGameGradeView(young!)?.ageAndRunway?.summary, "4yo");
});

test("calibrated commercial values render positive and negative % vs. claim", () => {
  assert.equal(signedClaimPercent(8), "+8%");
  assert.equal(signedClaimPercent(-20), "−20%");
  assert.equal(signedClaimPercent(0), "0%");

  const up = parseEntry({
    id: "value-up",
    horseName: "Plus Value",
    claimingPrice: 20000,
    stayblzScore: 80,
    commercialValueEstimate: { label: "$21.6K", lowUsd: 21600, highUsd: 21600, vsClaimPercent: 8, basis: "Calibrated residual" },
  });
  const down = parseEntry({
    id: "value-down",
    horseName: "Minus Value",
    claimingPrice: 12500,
    stayblzScore: 58,
    commercialValueEstimate: { label: "$10K", lowUsd: 10000, highUsd: 10000, vsClaimPercent: -20, basis: "Calibrated residual" },
  });
  assert.equal(commercialValueView(up!)?.vsClaim, "+8% vs. $20K claim");
  assert.equal(commercialValueView(up!)?.vsClaimTone, "up");
  assert.equal(commercialValueView(down!)?.vsClaim, "−20% vs. $12.5K claim");
  assert.equal(commercialValueView(down!)?.vsClaimTone, "down");
});
