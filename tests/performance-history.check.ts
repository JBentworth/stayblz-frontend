import assert from "node:assert/strict";
import test from "node:test";
import { dedupePerformanceHistory } from "../src/horses/performanceHistory.ts";
import type { RaceRecord } from "../src/components/community/api.ts";

function row(partial: Partial<RaceRecord> & { raceNumber?: number }): RaceRecord {
  return {
    id: partial.id ?? "r1",
    raceDate: partial.raceDate ?? "2026-12-18",
    track: partial.track ?? "Oaklawn Park",
    raceName: partial.raceName ?? "Race 5",
    distance: "",
    surface: "",
    finish: 1,
    fieldSize: 8,
    earningsCents: 0,
    notes: "",
    ...partial,
  };
}

test("performance history keeps one row per date, track, and race number", () => {
  const unique = dedupePerformanceHistory([
    row({ id: "a", raceDate: "2026-12-18", track: "Oaklawn Park", raceName: "Race 5", raceNumber: 5 }),
    row({ id: "b", raceDate: "2026-12-18", track: "Oaklawn Park", raceName: "Race 5", raceNumber: 5 }),
    row({ id: "c", raceDate: "2026-12-04", track: "Oaklawn Park", raceName: "Race 3", raceNumber: 3 }),
    row({ id: "d", raceDate: "2026-12-04", track: "Oaklawn Park", raceName: "Race 3", raceNumber: 3 }),
    row({ id: "e", raceDate: "2026-12-18", track: "Oaklawn Park", raceName: "Race 6", raceNumber: 6 }),
  ]);
  assert.deepEqual(unique.map((item) => item.id), ["a", "c", "e"]);
});
