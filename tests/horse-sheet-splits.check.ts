import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeCareerTracks, mergeDistanceSplits, mergeSplitRows } from "../src/components/stayblz-data/formfavUi.tsx";

test("track splits fold a slug and a display name into one display row", () => {
  const rows = mergeCareerTracks([
    { venue: "Turf Paradise", totalStarts: 2, wins: 1, places: 1, winRate: 0.5, placeRate: 0.5 },
    { venue: "turf-paradise", totalStarts: 1, wins: 0, places: 0, winRate: 0, placeRate: 0 },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].venue, "Turf Paradise");
  assert.equal(rows[0].totalStarts, 3);
  assert.equal(rows[0].wins, 1);
});

test("distance, jockey, and condition splits fold the same way", () => {
  const distances = mergeDistanceSplits([
    { distanceMeters: 366, totalStarts: 1, wins: 1 },
    { distanceMeters: 366, totalStarts: 1, wins: 0 },
  ]);
  assert.equal(distances.length, 1);
  assert.equal(distances[0].distanceLabel, "400y");
  assert.equal(distances[0].totalStarts, 2);

  const jockeys = mergeSplitRows(
    [
      { jockeyName: "Cerapio Figueroa", totalStarts: 1, wins: 1 },
      { jockeyName: "cerapio-figueroa", totalStarts: 1, wins: 0 },
    ],
    "jockeyName",
  );
  assert.equal(jockeys.length, 1);
  assert.equal(jockeys[0].jockeyName, "Cerapio Figueroa");
  assert.equal(jockeys[0].totalStarts, 2);

  const conditions = mergeSplitRows(
    [
      { condition: "Fast", totalStarts: 1, wins: 1 },
      { condition: "fast", totalStarts: 1, wins: 0 },
    ],
    "condition",
  );
  assert.equal(conditions.length, 1);
  assert.equal(conditions[0].condition, "Fast");
  assert.equal(conditions[0].totalStarts, 2);
});
