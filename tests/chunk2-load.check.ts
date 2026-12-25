import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
test("challenge year-pool load does not walk divisions one after another", () => {
  const source = readFileSync(new URL("../src/challenge/api.ts", import.meta.url), "utf8");
  assert.equal(source.includes("for (const division of CHALLENGE_DIVISIONS)"), false);
  assert.match(source, /Promise\.all\(CHALLENGE_DIVISIONS\.map/);
  assert.match(source, /export async function fetchYearPoolPayouts/);
});

test("challenge leaderboard paints the active division before the other boards", () => {
  const source = readFileSync(new URL("../src/challenge/LeaderboardPage.tsx", import.meta.url), "utf8");
  assert.match(source, /fetchLeaderboard\(firstDivision/);
  assert.equal(source.includes("fetchYearPoolPayouts"), false);
  assert.equal(source.includes("await fetchActiveQuarter"), false);
  assert.equal(source.includes("missing.map((id) => fetchLeaderboard"), false);
  assert.match(source, /afterShellIdle\(loadSecondary/);
  assert.match(source, /challengeVisitKey/);
});

test("challenge year pool paints from the YTD summary without waiting on the current quarter", () => {
  const source = readFileSync(new URL("../src/challenge/api.ts", import.meta.url), "utf8");
  assert.match(source, /First paint uses the YTD pool only/);
  assert.match(source, /export async function fillYearPoolCurrentQuarter/);
  assert.match(source, /CHALLENGE_READ_FRESH_MS/);
});

test("nominations gate starts race reads without waiting on a fresh features answer", () => {
  const source = readFileSync(new URL("../src/nominations/Gate.tsx", import.meta.url), "utf8");
  assert.match(source, /prefetchNominations/);
  assert.match(source, /nominationsApi\.races/);
  assert.match(source, /nominationsApi\.filters/);
  assert.match(source, /lastKnownFeatures/);
  assert.equal(source.includes("loadSchedule"), false);
});

test("nominations shop starts with a breed instead of waiting on horse lookup", () => {
  const source = readFileSync(new URL("../src/nominations/StakesDirectory.tsx", import.meta.url), "utf8");
  assert.match(source, /return "quarter_horse"/);
  assert.match(source, /loadFirstPage/);
  assert.doesNotMatch(source, /Promise\.all\(offsets\.map/);
});
