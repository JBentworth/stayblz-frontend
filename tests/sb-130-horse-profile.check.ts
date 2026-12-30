import assert from "node:assert/strict";
import { test } from "node:test";
import {
  NO_RACE_RECORD_LINKED,
  communityHeroStats,
  communityRaceRecordKnown,
  recordedRaceRows,
} from "../src/components/community/horseRaceRecord.ts";
import { catalogFollowStatus } from "../src/components/auction/saleCatalog.ts";
import type { RaceRecord } from "../src/components/community/api.ts";

const zeroStats = { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null };

function race(partial: Partial<RaceRecord> & Pick<RaceRecord, "id">): RaceRecord {
  return {
    raceDate: "2024-06-01",
    track: "Los Alamitos",
    raceName: "Allowance",
    distance: "350y",
    surface: "dirt",
    finish: 1,
    fieldSize: 8,
    earningsCents: 200000,
    notes: "",
    ...partial,
  };
}

test("SB-130 unlinked horses with no races are not a 0-0-0 record", () => {
  const horse = { raceData: null, stats: zeroStats };
  assert.equal(communityRaceRecordKnown(horse, []), false);
  assert.equal(NO_RACE_RECORD_LINKED, "No race record linked yet");
});

test("SB-130 linked race data keeps real zeros", () => {
  const horse = {
    raceData: { name: "Unraced", code: "gallops" as const, runnerId: 1, linkedAt: "2026-01-01T00:00:00.000Z", syncedAt: null },
    stats: zeroStats,
  };
  assert.equal(communityRaceRecordKnown(horse, []), true);
  assert.deepEqual(communityHeroStats(horse, []), { starts: 0, wins: 0, places: 0, shows: 0, lastRace: null });
});

test("SB-130 recorded races still count as a record", () => {
  const records = recordedRaceRows([
    race({ id: "r1", finish: 1 }),
    race({ id: "note", raceName: "Life Time Earnings", finish: null, earningsSummary: true }),
  ]);
  assert.equal(records.length, 1);
  const horse = { raceData: null, stats: { starts: 1, wins: 1, places: 0, shows: 0, earningsCents: 200000, lastRace: "2024-06-01" } };
  assert.equal(communityRaceRecordKnown(horse, records), true);
  assert.deepEqual(communityHeroStats(horse, records), { starts: 1, wins: 1, places: 0, shows: 0, lastRace: "2024-06-01" });
});

test("SB-130 stored career figures count even when the race list is empty", () => {
  const horse = { raceData: null, stats: { starts: 4, wins: 1, places: 1, shows: 0, earningsCents: 48000, lastRace: "2025-05-01" } };
  assert.equal(communityRaceRecordKnown(horse, []), true);
  assert.deepEqual(communityHeroStats(horse, []), { starts: 4, wins: 1, places: 1, shows: 0, lastRace: "2025-05-01" });
});

test("SB-130 a pending catalog lookup becomes a miss after the deadline", () => {
  assert.equal(catalogFollowStatus("pending", false), "pending");
  assert.equal(catalogFollowStatus("pending", true), "miss");
  assert.equal(catalogFollowStatus("error", false), "pending");
  assert.equal(catalogFollowStatus("error", true), "error");
  assert.equal(catalogFollowStatus("ready", true), "ready");
  assert.equal(catalogFollowStatus("miss", true), "miss");
});
