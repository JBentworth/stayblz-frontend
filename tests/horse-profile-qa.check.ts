import assert from "node:assert/strict";
import { test } from "node:test";
import {
  currentTrainerName,
  displaySurfaceName,
  mergeSurfaceSplits,
  parseHorseHistory,
  raceTypeLabel,
  reconcileFamilySummary,
  resolveHeaderStats,
  resolveStoredCareerRecord,
} from "../src/share/horseHistory.ts";
import { viewFromPublicHorse } from "../src/components/horses/communityHorseModel.ts";
import type { HorseSharePreview } from "../src/share/horseLinks.ts";

const horse = (partial: Partial<HorseSharePreview> = {}): HorseSharePreview => ({
  id: "ff_bestsugar",
  name: "Bestsugardaddyever",
  breed: "Thoroughbred",
  sex: "Gelding",
  age: "6 yrs",
  color: "Bay",
  sire: "Blofeld",
  dam: "Best Mom Ever",
  trainer: "Miguel Penaloza",
  photoUrl: null,
  photo: null,
  initials: "BE",
  raceData: true,
  starts: 26,
  wins: 6,
  places: 4,
  earnings: "$297,628",
  logCount: 26,
  statsWindow: "career",
  careerStats: { starts: 26, wins: 6, places: 4, shows: 5, earnings: "$297,628" },
  profilePath: "/h/ff_bestsugar",
  code: "gallops",
  description: "",
  ...partial,
});

test("SB-032 header and stored career use the fuller public record", () => {
  const history = parseHorseHistory({
    careerStats: { starts: 26, wins: 6, places: 4, shows: 5, earningsUsd: 297628 },
    profile: {
      trainer: "Jamie Ness",
      career: { starts: 24, wins: 6, places: 4, shows: 5, earnings: 297628 },
    },
    races: Array.from({ length: 26 }, (_, index) => ({
      date: `2024-${String(Math.floor(index / 28) + 1).padStart(2, "0")}-${String((index % 28) + 1).padStart(2, "0")}`,
      track: "Parx",
      raceNumber: (index % 9) + 1,
      finish: index < 6 ? 1 : index < 10 ? 2 : index < 15 ? 3 : 4,
      fieldSize: 8,
      raceClass: "Claiming",
    })),
  });
  const header = resolveHeaderStats(horse(), history, null, { preferLoadedHistory: true });
  const stored = resolveStoredCareerRecord(horse(), history, null, { preferLoadedHistory: true });
  assert.equal(header.starts, "26");
  assert.equal(stored.starts, 26);
  assert.equal(stored.wins, 6);
  assert.equal(stored.places, 4);
  assert.equal(stored.shows, 5);
});

test("SB-032 family summary stored-career sentence follows the public record", () => {
  const rewritten = reconcileFamilySummary(
    "Bestsugardaddyever is by Blofeld out of Best Mom Ever, by After Market. Most stored starts are on dirt. Stored career: 24 starts, 6-4-5, $297,628.",
    { starts: 26, wins: 6, places: 4, shows: 5, earnings: "$297,628" },
  );
  assert.match(rewritten, /Career: 26 starts, 6-4-5, \$297,628/);
  assert.doesNotMatch(rewritten, /Stored career: 24 starts/);
});

test("SB-032 a short stored log still does not replace a fuller career", () => {
  const history = parseHorseHistory({
    careerStats: { starts: 14, wins: 5, places: 2, shows: 0, earningsUsd: 297628 },
    races: [
      { date: "2026-12-07", track: "Parx", raceNumber: 4, finish: 4, fieldSize: 7 },
      { date: "2026-11-19", track: "Parx", raceNumber: 4, finish: 4, fieldSize: 6 },
    ],
  });
  const header = resolveHeaderStats(horse({ starts: 14, wins: 5, careerStats: { starts: 14, wins: 5, places: 2, earnings: "$297,628" } }), history, null, {
    preferLoadedHistory: true,
  });
  assert.equal(header.starts, "14");
  assert.equal(header.wins, "5");
});

test("SB-033 current trainer prefers the latest race over a stale stored profile", () => {
  const history = parseHorseHistory({
    trainer: "Miguel Penaloza",
    profile: { trainer: "Jamie Ness" },
    races: [
      { date: "2026-12-24", track: "Parx", raceNumber: 1, status: "entered", trainer: "Miguel Penaloza" },
      { date: "2026-12-07", track: "Parx", raceNumber: 4, finish: 4, trainer: "Miguel Penaloza" },
      { date: "2025-11-01", track: "Laurel Park", raceNumber: 7, finish: 2, trainer: "Jamie Ness" },
    ],
  });
  assert.equal(currentTrainerName("Miguel Penaloza", history), "Miguel Penaloza");
  const view = viewFromPublicHorse({
    horse: horse(),
    history,
    claim: null,
    claimPedigree: { sire: "", dam: "", damSire: "" },
    claimSex: "",
    card: null,
    workouts: [],
  });
  assert.equal(view.facts.find((fact) => fact.label === "Trainer")?.value, "Miguel Penaloza");
});

test("SB-034 surface splits merge case variants into one Dirt row", () => {
  assert.equal(displaySurfaceName("DIRT"), "Dirt");
  assert.equal(displaySurfaceName("dirt"), "Dirt");
  const merged = mergeSurfaceSplits([
    { label: "DIRT", starts: 13, wins: 4, places: 3, shows: 2 },
    { label: "dirt", starts: 8, wins: 1, places: 1, shows: 3 },
    { label: "TURF", starts: 1, wins: 0, places: 0, shows: 0 },
  ]);
  assert.deepEqual(
    merged.map((row) => [row.label, row.starts, row.wins, row.places, row.shows]),
    [
      ["Dirt", 21, 5, 4, 5],
      ["Turf", 1, 0, 0, 0],
    ],
  );
  const history = parseHorseHistory({
    races: [],
    profile: {
      surfaceSplits: [
        { label: "DIRT", starts: 13, wins: 4, places: 3, shows: 2 },
        { label: "dirt", starts: 8, wins: 1, places: 1, shows: 3 },
      ],
    },
  });
  assert.equal(history?.profile?.surfaceSplits.length, 1);
  assert.equal(history?.profile?.surfaceSplits[0]?.label, "Dirt");
  assert.equal(history?.profile?.surfaceSplits[0]?.starts, 21);
});

test("SB-037 missing class does not repeat Race 4, and claiming price fills the class", () => {
  const history = parseHorseHistory({
    races: [
      {
        date: "2026-11-19",
        track: "Parx",
        raceNumber: 4,
        race: null,
        raceClass: null,
        raceType: null,
        finish: 4,
        fieldSize: 6,
        claimingPrice: 5000,
        surface: null,
        chart: { surface: null, raceClass: null },
      },
      {
        date: "2026-12-07",
        track: "Parx",
        raceNumber: 4,
        race: "Claiming",
        raceClass: "CLAIMING",
        finish: 4,
        fieldSize: 7,
        surface: null,
        chart: { surface: "dirt" },
      },
    ],
  });
  const november = history!.races[0]!;
  const december = history!.races[1]!;
  assert.equal(november.raceClass, "Claiming");
  assert.equal(raceTypeLabel(november), "Claiming");
  assert.notEqual(raceTypeLabel(november), "Race 4");
  assert.equal(december.surface, "dirt");
  const view = viewFromPublicHorse({
    horse: horse(),
    history,
    claim: null,
    claimPedigree: { sire: "", dam: "", damSire: "" },
    claimSex: "",
    card: null,
    workouts: [],
  });
  const row = view.races.find((race) => race.date.startsWith("2026-11-19"));
  assert.equal(row?.raceName, "Claiming");
  assert.equal(row?.raceMeta, "Race 4");
  assert.notEqual(`${row?.raceName} / ${row?.raceMeta}`, "Race 4 / Race 4");
  assert.equal(view.races.find((race) => race.date.startsWith("2026-12-07"))?.surface, "Dirt");
});

test("SB-037 a race with no class or claiming price stays quiet instead of Race N / Race N", () => {
  const history = parseHorseHistory({
    races: [{ date: "2026-11-19", track: "Parx", raceNumber: 4, finish: 4, fieldSize: 6 }],
  });
  const view = viewFromPublicHorse({
    horse: horse(),
    history,
    claim: null,
    claimPedigree: { sire: "", dam: "", damSire: "" },
    claimSex: "",
    card: null,
    workouts: [],
  });
  assert.equal(view.races[0]?.raceName, "Class not on file");
  assert.equal(view.races[0]?.raceMeta, "Race 4");
});
