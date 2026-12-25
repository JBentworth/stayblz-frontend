import assert from "node:assert/strict";
import { test } from "node:test";
import { factorRowsFor } from "../src/claim-game/cardDisplay.ts";
import { parseEntry } from "../src/claim-game/parse.ts";
import { stayblzScoreViewFor, valueMeterFor } from "../src/claim-game/picks.ts";
import { parseStayblzScore, publicStayblzScore, tierFromStayblzScore } from "../src/stayblz/stayblzScore.ts";

const sevenFactors = [
  { key: "earningsStartVsTag", label: "Earnings/start vs tag", score: 16, maxWeight: 20, tier: "strong", displayValue: "1.8× tag" },
  { key: "formSoundnessWear", label: "Form/soundness/wear", score: 11, maxWeight: 15, tier: "good", displayValue: "Recent 2nd, no vet flag" },
  { key: "consistencyItm", label: "Consistency ITM %", score: 9, maxWeight: 15, tier: "good", displayValue: "48% ITM" },
  { key: "ownBlackType", label: "Own black type", score: 8, maxWeight: 15, tier: "good", displayValue: "G3 placed" },
  { key: "femaleFamily", label: "Female family", score: null, maxWeight: 15, tier: "unavailable", displayValue: "" },
  { key: "sireCommercialAppeal", label: "Sire commercial appeal", score: 10, maxWeight: 10, tier: "strong", displayValue: "$80,000 sire" },
  { key: "salesHistoryVsTag", label: "Sales history vs tag", score: 6, maxWeight: 10, tier: "neutral", displayValue: "$45,000 yearling" },
];

test("Stayblz Score fallback tiers follow 85/70/55/40", () => {
  assert.equal(tierFromStayblzScore(85), 5);
  assert.equal(tierFromStayblzScore(84), 4);
  assert.equal(tierFromStayblzScore(70), 4);
  assert.equal(tierFromStayblzScore(69), 3);
  assert.equal(tierFromStayblzScore(55), 3);
  assert.equal(tierFromStayblzScore(54), 2);
  assert.equal(tierFromStayblzScore(40), 2);
  assert.equal(tierFromStayblzScore(39), 1);
  const elite = parseEntry({ id: "cut-85", horseName: "Cutoff Horse", stayblzScore: 85 });
  assert.equal(valueMeterFor(elite!)?.tier, 5);
  assert.equal(valueMeterFor(elite!)?.label, "Elite");
  const caution = parseEntry({ id: "cut-39", horseName: "Caution Horse", overallScore: 39 });
  assert.equal(valueMeterFor(caution!)?.tier, 1);
  assert.equal(valueMeterFor(caution!)?.label, "Caution");
});

test("backend valueTier and valueTierLabel win over the fallback cutoffs", () => {
  const entry = parseEntry({
    id: "backend-tier",
    horseName: "Backend Tier",
    stayblzScore: 72,
    valueTier: 5,
    valueTierLabel: "Elite",
    valueTierPhrase: "Top 3% of this week's pool",
  });
  const meter = valueMeterFor(entry!);
  assert.equal(meter?.score, 72);
  assert.equal(meter?.tier, 5);
  assert.equal(meter?.label, "Elite");
  assert.equal(meter?.phrase, "Top 3% of this week's pool");
});

test("7-factor Stayblz Score shows confidence, sex track, and neutral missing factors", () => {
  const entry = parseEntry({
    id: "seven-1",
    horseName: "Lucky Heiress",
    sex: "Filly",
    claimingPrice: 62500,
    stayblzScore: 78,
    valueTier: 4,
    valueTierLabel: "Strong",
    dataConfidence: "medium",
    factorsOnFile: 6,
    factorsTotalCount: 7,
    sexTrackLabel: "Fillies & Mares",
    claimingTagBasis: "Scored against the $62,500 tag",
    scoreBreakdown: { factors: sevenFactors, factorsAvailableCount: 6, factorsTotalCount: 7 },
  });
  assert.ok(entry);
  assert.equal(entry!.scoreMode, "seven");
  const view = stayblzScoreViewFor(entry!, factorRowsFor(entry!));
  assert.equal(view?.line, "78 / 100");
  assert.equal(view?.label, "Strong");
  assert.equal(view?.confidence, "Medium");
  assert.match(view?.confidenceLine ?? "", /6 of 7 factors on file/);
  assert.equal(view?.sexTrackLabel, "Fillies & Mares");
  assert.equal(view?.claimingTagBasis, "Scored against the $62,500 tag");
  assert.equal(view?.factors.length, 7);
  assert.equal(view?.factors[4]?.value, "Not on file (neutral)");
  assert.equal(view?.factors[4]?.points, null);
  assert.equal(view?.factors[0]?.value, "1.8× tag");
  assert.equal(factorRowsFor(entry!)[4]?.value, "Not on file (neutral)");
});

test("8-factor and legacy Value Meter payloads still parse", () => {
  const eight = parseEntry({
    id: "eight-1",
    horseName: "Eight Factor",
    overallScore: 78,
    valueTier: 4,
    valueTierLabel: "Strong Value",
    scoreBreakdown: {
      factorsTotalCount: 8,
      factorsAvailableCount: 7,
      factors: [
        { key: "stallionFee", displayValue: "$80,000", tier: "strong", score: 10, maxWeight: 12 },
        { key: "raceRecord", displayValue: "3-1-2-4", tier: "good", score: 8, maxWeight: 12 },
        { key: "salesHistory", displayValue: "$45,000 yearling", tier: "neutral", score: 5, maxWeight: 10 },
        { key: "siblings", displayValue: "", tier: "unavailable", score: null, maxWeight: 8 },
        { key: "stakesWins", displayValue: "0", tier: "neutral", score: 4, maxWeight: 16 },
        { key: "stakesPlaced", displayValue: "G3 Placed", tier: "good", score: 8, maxWeight: 12 },
        { key: "winRatio", displayValue: "10.7%", tier: "good", score: 7, maxWeight: 12 },
        { key: "earningsPerStart", displayValue: "$24.4K / start", tier: "good", score: 12, maxWeight: 18 },
      ],
    },
  });
  assert.equal(eight?.scoreMode, "eight");
  assert.equal(valueMeterFor(eight!)?.label, "Strong Value");
  assert.equal(factorRowsFor(eight!).length, 8);
  assert.equal(factorRowsFor(eight!)[3]?.value, "Not on file (neutral)");

  const legacy = parseEntry({
    id: "legacy-meter",
    horseName: "Legacy Meter",
    relativeValueScore: 72,
    valueTier: 3,
    valueTierLabel: "Solid Value",
    valueTierPhrase: "Top 28% of this week's pool",
  });
  assert.equal(valueMeterFor(legacy!)?.score, 72);
  assert.equal(valueMeterFor(legacy!)?.label, "Solid Value");
  assert.equal(valueMeterFor(legacy!)?.phrase, "Top 28% of this week's pool");
});

test("public horse Stayblz Score reads stayblzScore and scoreBreakdown only", () => {
  const shown = publicStayblzScore({
    horse: { name: "Lucky Heiress", sex: "Mare" },
    stayblzScore: 81,
    valueTierLabel: "Strong",
    dataConfidence: "high",
    scoreBreakdown: { factors: sevenFactors, factorsAvailableCount: 6, factorsTotalCount: 7 },
  });
  assert.equal(shown?.score, 81);
  assert.equal(shown?.label, "Strong");
  assert.equal(shown?.confidence, "High");
  assert.equal(shown?.factors[4]?.value, "Not on file (neutral)");
  assert.equal(publicStayblzScore({ horse: { name: "No Score" } }), null);
  assert.equal(parseStayblzScore({ overallScore: 70 })?.label, "Strong");
});
