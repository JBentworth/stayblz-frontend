import assert from "node:assert/strict";
import { test } from "node:test";
import { identityMeta, parseEntry, sexLine } from "../src/claim-game/parse.ts";
import { conciseCommercialBasis, sanitizeRiskNotes, shortTimeZone, watchOutsFor } from "../src/claim-game/cardDisplay.ts";
import {
  claimGameGradeView,
  letterGradeFromScore,
  parseCategoryGrades,
  parseLetterGrade,
} from "../src/lib/claimGameGrades.ts";

test("score-to-grade mapping follows the approved A+ to D cutoffs", () => {
  assert.equal(letterGradeFromScore(90), "A+");
  assert.equal(letterGradeFromScore(89), "A");
  assert.equal(letterGradeFromScore(85), "A");
  assert.equal(letterGradeFromScore(84), "A-");
  assert.equal(letterGradeFromScore(80), "A-");
  assert.equal(letterGradeFromScore(79), "B+");
  assert.equal(letterGradeFromScore(75), "B+");
  assert.equal(letterGradeFromScore(74), "B");
  assert.equal(letterGradeFromScore(70), "B");
  assert.equal(letterGradeFromScore(69), "B-");
  assert.equal(letterGradeFromScore(65), "B-");
  assert.equal(letterGradeFromScore(64), "C+");
  assert.equal(letterGradeFromScore(58), "C+");
  assert.equal(letterGradeFromScore(57), "C");
  assert.equal(letterGradeFromScore(50), "C");
  assert.equal(letterGradeFromScore(49), "C-");
  assert.equal(letterGradeFromScore(42), "C-");
  assert.equal(letterGradeFromScore(41), "D");
  assert.equal(parseLetterGrade("a-"), "A-");
});

test("populated categories render from real entry fields and skip empty boxes", () => {
  const entry = parseEntry({
    id: "grade-1",
    horseName: "Claim Value Filly",
    sex: "F",
    age: 4,
    sire: "Creative Cause",
    dam: "American Story",
    damSire: "Ghostzapper",
    claimingPrice: 10000,
    earningsUsd: 66600,
    earningsToTag: 6.7,
    recordText: "18-4-3-2",
    stayblzScore: 78,
    commercialValueEstimate: { lowUsd: 36300, highUsd: 62000, label: "$36.3K – $62K" },
  });
  assert.ok(entry);
  const view = claimGameGradeView(entry!);
  assert.equal(view?.score, 78);
  assert.equal(view?.overallGrade, "B+");
  assert.equal(view?.basedOn, "Based on 3 categories");
  assert.deepEqual(view?.categories.map((row) => row.id), ["claimValue", "raceRecord", "pedigreeSire"]);
  assert.match(view?.categories[0]?.detail ?? "", /\$66\.6K earned · 6\.7x \$10K tag/);
  assert.equal(view?.missingLine, "Not on file: Black Type & Family, Auction Market");
  assert.equal(view?.categories.some((row) => /not on file/i.test(row.detail)), false);
});

test("auction market is a bonus category only when sale history is on file", () => {
  const sold = parseEntry({
    id: "sale-grade",
    horseName: "Sale Horse",
    claimingPrice: 25000,
    stayblzScore: 81,
    salesHistoryText: "OBSMAR'22 $260K",
    salePriceUsd: 260000,
    saleToTag: 10.4,
    sire: "Into Mischief",
  });
  const view = claimGameGradeView(sold!);
  const auction = view?.categories.find((row) => row.id === "auctionMarket");
  assert.ok(auction);
  assert.match(auction?.detail ?? "", /OBSMAR'22/);
  assert.match(auction?.detail ?? "", /10\.4x tag/);

  const thin = parseEntry({
    id: "no-sale",
    horseName: "No Sale",
    claimingPrice: 8000,
    stayblzScore: 60,
    sire: "Tapit",
  });
  const thinView = claimGameGradeView(thin!);
  assert.equal(thinView?.categories.some((row) => row.id === "auctionMarket"), false);
  assert.match(thinView?.missingLine ?? "", /Auction Market/);
});

test("backend overallGrade and categoryGrades win when the pick card sends them", () => {
  const entry = parseEntry({
    id: "backend-grades",
    horseName: "Backend Grade",
    stayblzScore: 72,
    sire: "Gun Runner",
    earningsUsd: 42000,
    claimingPrice: 8000,
    pickCard: {
      overallGrade: "A-",
      categoryGrades: {
        claimValue: { grade: "A", detail: "$42K earned · 5.3x $8K tag", score: 86 },
        pedigreeSire: { grade: "B+", detail: "$60,000 · Lane's End" },
      },
      missingCategories: ["auctionMarket", "raceRecord"],
    },
  });
  assert.equal(entry?.overallGrade, "A-");
  assert.equal(parseCategoryGrades(entry?.categoryGrades).length >= 2, true);
  const view = claimGameGradeView(entry!);
  assert.equal(view?.overallGrade, "A-");
  assert.equal(view?.categories.find((row) => row.id === "claimValue")?.grade, "A");
  assert.equal(view?.categories.find((row) => row.id === "pedigreeSire")?.detail, "$60,000 · Lane's End");
  assert.equal(view?.categories.some((row) => row.id === "auctionMarket"), false);
});

test("card identity, timezones, commercial basis, and risk dumps stay clean", () => {
  const mare = parseEntry({
    id: "mare-1",
    horseName: "Clean Mare",
    sex: "M",
    sexLine: "Sex: MARE - breeding-future prospect.",
    age: 4,
    breedingFutureCategory: "breeding_future",
  });
  assert.equal(sexLine(mare!), "Mare");
  assert.equal(identityMeta(mare!), "4yo • Mare");
  assert.equal(shortTimeZone("America/New_York"), "ET");
  assert.equal(shortTimeZone("America/Chicago"), "CT");
  assert.equal(shortTimeZone("America/Denver"), "MT");
  assert.equal(shortTimeZone("America/Los_Angeles"), "PT");
  assert.equal(conciseCommercialBasis("Racing residual from recent Oaklawn claimers. Extra sentence should drop."), "Racing residual from recent Oaklawn claimers.");
  assert.deepEqual(
    sanitizeRiskNotes("Also-eligible ( 12/4/26 | 6th (91) | OP | 6f | Dirt-Muddy | OP STR (12/20/2026-R) ) | Tizianna (114)"),
    ["Also-eligible"],
  );
  const risky = parseEntry({
    id: "risk-1",
    horseName: "Risk Horse",
    stayblzScore: 50,
    scoutBrief: { riskNotes: "Also-eligible ( 12/4/26 | 6th (91) | OP | 6f | Dirt-Muddy )" },
    vetListChecked: false,
  });
  const watch = watchOutsFor(risky!, []);
  assert.equal(watch.includes("Also-eligible"), true);
  assert.equal(watch.some((line) => line.includes("|")), false);
});

test("Race Record ITM uses the labeled start count in 'N sts: W-P-S' records", () => {
  const detailFor = (recordText: string) => {
    const entry = parseEntry({ id: `itm-${recordText}`, horseName: "Record Horse", claimingPrice: 10000, recordText, stayblzScore: 60 });
    assert.ok(entry);
    return claimGameGradeView(entry!)?.categories.find((row) => row.id === "raceRecord")?.detail ?? "";
  };
  // 3 wins + 5 places + 5 shows = 13 of 20 starts.
  assert.equal(detailFor("20 sts: 3-5-5"), "20 sts: 3-5-5 · 65% ITM");
  // 3 + 5 + 3 = 11 of 11 starts.
  assert.equal(detailFor("11 sts: 3-5-3"), "11 sts: 3-5-3 · 100% ITM");
  assert.equal(detailFor("23 starts: 4-3-5"), "23 starts: 4-3-5 · 52.2% ITM");
  // Four-part unlabeled records stay starts-wins-places-shows: 4 + 3 + 2 = 9 of 18.
  assert.equal(detailFor("18-4-3-2"), "18-4-3-2 · 50% ITM");
  // An unlabeled wins-places-shows triple has no start count, so no ITM is shown rather than an impossible one.
  assert.doesNotMatch(detailFor("3-5-5"), /ITM/);
  for (const record of ["20 sts: 3-5-5", "11 sts: 3-5-3", "23 starts: 4-3-5", "18-4-3-2", "3-5-5"]) {
    const itm = /(\d+(?:\.\d+)?)% ITM/.exec(detailFor(record));
    if (itm) assert.ok(Number(itm[1]) <= 100, `${record} showed ${itm[1]}% ITM`);
  }
});
