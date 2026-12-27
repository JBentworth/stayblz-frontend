import test from "node:test";
import assert from "node:assert/strict";
import { reconcileTagMultiples, scoutProse } from "../src/claim-game/picks";
import { parseEntry } from "../src/claim-game/parse";
import { claimGameGradeView } from "../src/lib/claimGameGrades";

test("SB-085: reconcileTagMultiples recomputes stale tag multiples for Music Clarifcation and Sara's Shaman", () => {
  assert.equal(
    reconcileTagMultiples(
      "Auction sale $47,000 (9.4x $5,000 tag); career earnings $57,170 (11.4x $5,000 tag). KEESEP'23 $47K",
      8000,
    ),
    "Auction sale $47,000 (5.9x $8,000 tag); career earnings $57,170 (7.1x $8,000 tag). KEESEP'23 $47K",
  );
  assert.equal(
    reconcileTagMultiples(
      "Career earnings $60,000 (2x $30,000 tag); auction sale $90,000 (3x $30,000 tag).",
      17500,
    ),
    "Career earnings $60,000 (3.4x $17,500 tag); auction sale $90,000 (5.1x $17,500 tag).",
  );
  assert.equal(
    reconcileTagMultiples("Auction sale $47,000 (5.9x $8,000 tag).", 8000),
    "Auction sale $47,000 (5.9x $8,000 tag).",
  );
  assert.equal(
    reconcileTagMultiples("Auction sale $47,000 (9.4x $5,000 tag).", null),
    "Auction sale $47,000 (9.4x $5,000 tag).",
  );
});

test("SB-085: scoutProse reconciles carried summaryNotes against entry.claimingPrice", () => {
  const entry = parseEntry({
    horseName: "Music Clarifcation",
    claimingPrice: 8000,
    trackName: "Tampa Bay Downs",
    raceDate: "2026-12-27",
    scoutBrief: {
      summaryNotes: "Auction sale $47,000 (9.4x $5,000 tag); career earnings $57,170 (11.4x $5,000 tag). KEESEP'23 $47K",
    },
    whySummary: "Music Clarifcation has earned $57,170 against an $8,000 tag (7× the tag).",
  });
  assert.ok(entry);
  const lines = scoutProse(entry);
  assert.ok(lines.some((line) => line.includes("5.9x $8,000 tag") && line.includes("7.1x $8,000 tag")), `unexpected lines: ${lines.join(" | ")}`);
  assert.ok(!lines.some((line) => line.includes("$5,000 tag")), `stale $5,000 tag remained: ${lines.join(" | ")}`);
});

test("SB-085: raceRecordCategory computes 38.2% ITM for reconciled Chiringo 34-start lifetime record", () => {
  const entry = parseEntry({
    horseName: "Chiringo",
    claimingPrice: 12500,
    record: "34 sts: 5-3-5",
    earningsUsd: 411622,
    trackName: "Gulfstream Park",
    raceDate: "2026-12-27",
  });
  assert.ok(entry);
  const grades = claimGameGradeView(entry);
  assert.ok(grades, "grade view should be present");
  const recordCat = grades.categories.find((cat) => cat.id === "raceRecord");
  assert.ok(recordCat, "raceRecord category should be present");
  assert.ok(recordCat.detail.includes("34 sts: 5-3-5") && recordCat.detail.includes("38.2% ITM"), `unexpected detail: ${recordCat.detail}`);
});
