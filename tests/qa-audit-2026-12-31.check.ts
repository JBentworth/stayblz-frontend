import assert from "node:assert/strict";
import { test } from "node:test";
import { upcomingRaces, raceStillUpcoming } from "../src/components/overview/upcomingRaces.ts";
import { watchWindowRecord } from "../src/components/overview/watchRecord.ts";
import type { WatchHorse } from "../src/components/overview/raceWatch.ts";
import { trackerAgeLabel, trackerFactLine } from "../src/trackerDisplay.ts";
import { displayTrackSlugsInText } from "../src/trackSlug.ts";
import { suggestionReason } from "../src/nominations/format.ts";
import { racingAge } from "../src/nominations/racingAge.ts";
import { stakesAttentionDetail } from "../src/workspaceAttention.ts";
import { mergeHorseNominations } from "../src/nominations/nominationsFromSchedule.ts";
import { assembleRaceYear, raceYearSummary } from "../src/nominations/raceYearUtils.ts";
import { isTrackGoing, splitConditionRows } from "../src/components/stayblz-data/conditionSplits.ts";
import { startsLogNote } from "../src/share/horseHistory.ts";
import type { HorseNomination, ScheduleItem } from "../src/nominations/api.ts";

test("SB-034 drops races whose post time has passed", () => {
  const now = Date.parse("2026-12-31T18:01:00-07:00");
  assert.equal(raceStillUpcoming({ date: "2026-12-31", startTime: "2026-12-31T17:50:00-07:00" }, now), false);
  assert.equal(raceStillUpcoming({ date: "2026-12-31", startTime: "2026-12-31T18:10:00-07:00" }, now), true);
  const kept = upcomingRaces(
    [
      { date: "2026-12-31", startTime: "2026-12-31T17:50:00-07:00", raceName: "Race 5" },
      { date: "2026-12-31", startTime: "2026-12-31T18:10:00-07:00", raceName: "Race 6" },
    ],
    now,
  );
  assert.deepEqual(kept.map((row) => row.raceName), ["Race 6"]);
});

test("SB-035 counts a last-30-day start when the API record is still 0-0-0", () => {
  const horse = {
    key: "fedra",
    name: "Fedra",
    linked: true,
    raceData: { name: "Fedra", code: "gallops" },
    coverImageId: null,
    lists: [],
    race: {
      starts: 0,
      wins: 0,
      places: 0,
      trainer: null,
      jockey: null,
      lastStart: { date: "2026-12-19", track: "Los Alamitos", slug: "los-alamitos", position: 5, raceNumber: 4, code: "gallops", country: "us", timezone: "America/Los_Angeles", fieldSize: 8 },
      nextEntry: null,
      recent: [],
    },
  } as unknown as WatchHorse;
  assert.deepEqual(watchWindowRecord(horse, "2026-12-01", "2026-12-31"), { starts: 1, wins: 0, places: 0 });
});

test("SB-038 shows Age unknown and drops a trailing separator", () => {
  assert.equal(trackerAgeLabel(0), "Age unknown");
  assert.equal(trackerAgeLabel(null), "Age unknown");
  assert.equal(trackerFactLine({ breed: "Quarter Horse", age: 0, location: "" }), "Quarter Horse · Age unknown");
  assert.equal(trackerFactLine({ breed: "Thoroughbred", age: 7, location: "Turf Paradise" }), "Thoroughbred · 7 yo · Turf Paradise");
});

test("SB-036 turns a track slug into a display name", () => {
  assert.equal(displayTrackSlugsInText("Fedra finished 5th at los-alamitos on Dec 19."), "Fedra finished 5th at Los Alamitos on Dec 19.");
});

test("SB-033 rewrites the open age range and keeps current age", () => {
  assert.equal(
    suggestionReason("Foaled 2019 -> age 8 is inside 4-", [], 7),
    "Foaled 2019 · age 7 now · age 8 for this race · fits 4 and up",
  );
  assert.equal(racingAge(2019, 2026), 7);
});

test("SB-033 counts schedule nominations even when the horse id differs", () => {
  const schedule = [
    {
      horseId: "barn-horse",
      horseName: "Sb Hoonagain",
      raceId: "wy-maturity",
      raceName: "Wyoming Bred Maturity (SWD)",
      trackName: "Sweetwater Downs",
      deadlineId: "due-1",
      label: "Sustaining",
      eventKind: "deadline",
      dueOn: "2027-01-15",
      amountCents: 15000,
      paymentStatus: "unpaid",
      eligibleHorses: [],
      pointed: false,
    },
  ] as unknown as ScheduleItem[];
  const merged = mergeHorseNominations("d93b001a-674b-4785-bac0-8f8191bc7908", [] as HorseNomination[], schedule);
  assert.equal(merged.length, 1);
  const rows = assembleRaceYear(schedule, merged);
  const summary = raceYearSummary(rows, 2027, "2027-01-01");
  assert.equal(summary.raceCount, 1);
  assert.equal(summary.owedCents, 15000);
});

test("SB-037 shows one stakes date", () => {
  assert.equal(
    stakesAttentionDetail({
      trackName: "Sweetwater Downs",
      dueOn: "2027-01-15",
      label: "January 15 $150 ($100 per horse for 2027 WABRA members).",
    }),
    "Sweetwater Downs · January 15 $150 ($100 per horse for 2027 WABRA members).",
  );
});

test("SB-041 keeps race books out of track conditions and explains a short log", () => {
  assert.equal(isTrackGoing("Fast"), true);
  assert.equal(isTrackGoing("Open | 3 year olds and up"), false);
  const split = splitConditionRows([
    { condition: "Fast", totalStarts: 2 },
    { condition: "Open | 3 year olds and up", totalStarts: 1 },
  ]);
  assert.deepEqual(split.track.map((row) => row.condition), ["Fast"]);
  assert.deepEqual(split.race.map((row) => row.condition), ["Open | 3 year olds and up"]);
  assert.equal(startsLogNote("5", 4), "Career record: 5 starts. The race log lists 4 finished races.");
});
