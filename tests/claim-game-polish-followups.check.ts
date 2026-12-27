import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dayTabLabel, poolInPickWindow, reconcileTagMultiples, parseWeeklyPicks } from "../src/claim-game/picks";
import { parseEntry } from "../src/claim-game/parse";
import { claimGameGradeView } from "../src/lib/claimGameGrades";
import { formatTagMultiple } from "../src/claim-game/tagMultiple";

function entry(row: Record<string, unknown>) {
  const parsed = parseEntry(row);
  assert.ok(parsed, "entry should parse");
  return parsed;
}

test("Tomorrow (0): board fallback pool keeps only horses racing inside the requested day window", () => {
  const weekly = parseWeeklyPicks({
    window: "tomorrow",
    windowStart: "2026-12-28",
    windowEnd: "2026-12-28",
    tomorrowPickCount: 0,
    picks: [],
    windows: {
      today: { start: "2026-12-27", end: "2026-12-27", pickCount: 1 },
      tomorrow: { start: "2026-12-28", end: "2026-12-28", pickCount: 0 },
      week: { start: "2026-12-27", end: "2027-01-02", pickCount: 8 },
    },
  }, parseEntry);
  assert.ok(weekly);
  const pool = [
    entry({ horseName: "Today Horse", raceDate: "2026-12-27", claimingPrice: 10000 }),
    entry({ horseName: "Blue Heavenly", raceDate: "2026-12-28", claimingPrice: 15000 }),
    entry({ horseName: "Week Horse", raceDate: "2026-12-30", claimingPrice: 8000 }),
  ];
  assert.deepEqual(poolInPickWindow(pool, weekly).map((row) => row.horseName), ["Blue Heavenly"]);
});

test("Tomorrow (0): pool rows without a race date or payloads without bounds are left alone", () => {
  const pool = [entry({ horseName: "No Date", claimingPrice: 5000 })];
  assert.equal(poolInPickWindow(pool, { window: "tomorrow", windowStart: "", windowEnd: "", windows: null }).length, 1);
  const dated = [entry({ horseName: "Today Horse", raceDate: "2026-12-27", claimingPrice: 5000 })];
  assert.equal(poolInPickWindow(dated, { window: "", windowStart: "", windowEnd: "", windows: null }).length, 1);
});

test("Tomorrow (0): the day tab label uses the reconciled count of picks on screen", () => {
  const weekly = parseWeeklyPicks({ window: "tomorrow", tomorrowPickCount: 0, picks: [] }, parseEntry);
  assert.equal(dayTabLabel("tomorrow", 1, weekly), "Tomorrow (1)");
  assert.equal(dayTabLabel("tomorrow", 0, weekly), "Tomorrow (0)");
  const board = readFileSync("src/claim-game/Board.tsx", "utf8");
  assert.match(board, /dayWindow === "tomorrow" \? shownExact : serverTomorrow/);
  const api = readFileSync("src/claim-game/api.ts", "utf8");
  assert.match(api, /pool = parsed \? poolInPickWindow\(ranked, parsed\) : ranked;/);
});

test("0.1x rounding: half cases round half-up so badge and prose agree (11.35 -> 11.4x, 8.95 -> 9x)", () => {
  assert.equal(formatTagMultiple(11.35), "11.4x");
  assert.equal(formatTagMultiple(8.95), "9x");
  assert.equal(formatTagMultiple(9), "9x");
  assert.equal((11.35).toFixed(1), "11.3", "documents the toFixed half-case this replaces");
});

test("0.1x rounding: Claim Value badge matches prose computed from the same earnings and tag", () => {
  // 181,600 / 16,000 = 11.35
  const spirit = entry({ horseName: "Spirit Of Victory", claimingPrice: 16000, earningsUsd: 181600, earningsToTag: 11.35, raceDate: "2026-12-27" });
  const grades = claimGameGradeView(spirit);
  const claim = grades?.categories.find((cat) => cat.id === "claimValue");
  assert.ok(claim, "claim value category");
  assert.match(claim.detail, /11\.4x/);
  assert.equal(
    reconcileTagMultiples("Career earnings $181,600 (11.3x $16,000 tag)", 16000),
    "Career earnings $181,600 (11.4x $16,000 tag)",
  );
});

test("Still loading: Claim Game route prefetch is background so it cannot leave the global slow pill up", () => {
  const prefetch = readFileSync("src/routeDataPrefetch.ts", "utf8");
  const block = prefetch.slice(prefetch.indexOf('path === "/claim-game"'), prefetch.indexOf('path === "/stayblz-data"'));
  const calls = block.match(/api\.get\([^;]*\)/g) ?? [];
  assert.equal(calls.length, 3);
  for (const call of calls) assert.match(call, /background: true/);
});
