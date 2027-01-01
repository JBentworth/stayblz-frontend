import assert from "node:assert/strict";
import test from "node:test";
import { meetingWindow } from "../src/components/stayblz-data/formfavUi.tsx";
import { dayPillLabel, meetingHasRaces, meetingMatches, raceConditions, raceRowMeta, raceWagers, titleCaseLabel, wagerParts } from "../src/components/stayblz-data/meetingSearch.ts";
import { medicationLabel, pedigreeLine, seasonStatsLabel, weightLabel } from "../src/components/stayblz-data/runnerSheet.tsx";
import type { Meeting, RaceDetail } from "../src/components/stayblz-data/formfavApi.ts";

test("entriesAhead widens the meetings window to 28 days and 29-day spans", () => {
  assert.deepEqual(meetingWindow(false), { maxDays: 7, maxSpan: 7 });
  assert.deepEqual(meetingWindow(true), { maxDays: 28, maxSpan: 29 });
});

test("day pills name today and later cards with the track count", () => {
  assert.equal(dayPillLabel("2026-12-21", "2026-12-21", 3), "Today · 3");
  assert.equal(dayPillLabel("2026-12-26", "2026-12-21", 10), "Sat Dec 26 · 10");
});

test("meeting search matches a horse, jockey, or trainer on the loaded card", () => {
  const meeting = {
    date: "2026-12-26",
    raceCode: "gallops",
    timezone: "America/Los_Angeles",
    track: "Santa Anita",
    slug: "santa-anita",
    country: "us",
    abandoned: false,
    races: [{ number: 1, name: "Allowance", distance: "6f", raceClass: "Allowance", abandoned: false, startTime: null, timezone: "America/Los_Angeles", runners: 1 }],
  } as Meeting;
  const detail = {
    form: { runners: [{ name: "Jackson Road", jockey: "Sebastian Orellana", trainer: "Miguel Penaloza" }] },
  } as RaceDetail;
  const details = new Map([["2026-12-26|santa-anita|gallops|1", detail]]);
  assert.equal(meetingMatches(meeting, "santa", details), true);
  assert.equal(meetingMatches(meeting, "jackson", details), true);
  assert.equal(meetingMatches(meeting, "orellana", details), true);
  assert.equal(meetingMatches(meeting, "penaloza", details), true);
  assert.equal(meetingMatches(meeting, "zzzz", details), false);
});

test("race conditions, wager menus, and runner lines stay readable", () => {
  assert.equal(raceConditions({ conditions: "Open | 3 Year Olds And Up" }), "Open | 3 Year Olds And Up");
  assert.equal(raceWagers({ wagers: "Exacta / Trifecta / Pick 3" }), "Exacta / Trifecta / Pick 3");
  assert.deepEqual(wagerParts("Daily Double / Pick 3 / Exacta / 50 cent Trifecta / Pick 4 / 10 cent Superfecta"), [
    "Daily Double",
    "Pick 3",
    "Exacta",
    "50 cent Trifecta",
    "Pick 4",
    "10 cent Superfecta",
  ]);
  assert.equal(pedigreeLine({ sire: "Good Magic", dam: "Dark Before Dawn", damSire: "Ghostzapper" }), "Good Magic x Dark Before Dawn (Ghostzapper)");
  assert.equal(weightLabel("115"), "115 lb");
  assert.equal(weightLabel("115 lb"), "115 lb");
  assert.equal(weightLabel("56"), "123 lb");
  assert.equal(weightLabel("56 kg"), "123 lb");
  assert.equal(medicationLabel("L"), "L Lasix");
  assert.equal(medicationLabel("L1"), "L1 Lasix");
  assert.equal(seasonStatsLabel({ starts: "229", winPct: "9", itmPct: "27" }), "229 starts / 9% win / 27% ITM");
});

test("race rows drop a class the title already names and title-case any class that remains", () => {
  assert.equal(titleCaseLabel("MAIDEN CLAIMING"), "Maiden Claiming");
  assert.equal(
    raceRowMeta(
      { number: 1, name: "Maiden Claiming", distance: "6f", raceClass: "MAIDEN CLAIMING", abandoned: false, startTime: null, timezone: null, runners: 8 },
      { clock: "12:15 PM MST", distance: "1m", surface: "Dirt" },
    ),
    "12:15 PM MST · 1m · Dirt",
  );
  assert.equal(
    raceRowMeta(
      { number: 8, name: "Delta Downs Gold Cup", distance: "1m", raceClass: "STAKES", abandoned: false, startTime: null, timezone: null, runners: 8 },
      { clock: "5:00 PM MST", distance: "1m", surface: "Dirt" },
    ),
    "5:00 PM MST · 1m · Dirt · Stakes",
  );
  assert.equal(meetingHasRaces({ date: "2026-12-24", raceCode: "gallops", timezone: "America/New_York", track: "Tampa Bay Downs", slug: "tampa-bay-downs", country: "us", abandoned: false, races: [] }), false);
});
