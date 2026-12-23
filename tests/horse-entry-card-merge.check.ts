import assert from "node:assert/strict";
import { test } from "node:test";
import { factsFromRace } from "../src/share/horseCardFacts.ts";
import { enteredRaces, entryFromRace, mergeEnteredEntry, parseHorseHistory } from "../src/share/horseHistory.ts";

test("entered rows keep history values and fill blanks from the loaded race card", () => {
  const history = parseHorseHistory({
    name: "Classic Legacy",
    sex: "colt",
    foalYear: 2023,
    damSire: "Distorted Humor",
    races: [
      {
        date: "2026-12-26",
        track: "Oaklawn Park",
        raceNumber: 7,
        status: "entered",
        distance: null,
        surface: null,
        raceClass: null,
        purse: null,
        claimingPrice: null,
        fieldSize: null,
        jockey: null,
        odds: null,
        morningLine: null,
        weight: null,
      },
    ],
  });
  const entered = enteredRaces(history)[0];
  assert.ok(entered);
  const card = factsFromRace(
    {
      form: {
        date: "2026-12-26",
        track: "Oaklawn Park",
        raceNumber: 7,
        distance: "6 furlongs",
        surface: "dirt",
        raceClass: "Maiden",
        condition: null,
        weather: null,
        abandoned: false,
        startTime: "2026-12-26T21:00:00Z",
        timezone: "America/Chicago",
        prizeMoney: "$100,000",
        numberOfRunners: 8,
        claimingPrice: 50000,
        runners: [
          {
            number: 7,
            name: "Classic Legacy",
            jockey: "R Rafael",
            trainer: "Cipriano Contreras",
            weight: 122,
            claim: null,
            barrier: 7,
            age: 3,
            sex: "colt",
            sire: "Into Mischief",
            dam: "Distorted Legacy",
            careerPrizeMoney: null,
            form: "1",
            last20Starts: null,
            scratched: false,
            stats: null,
            speedMap: null,
            classProfile: null,
            badges: [],
            damSire: "Distorted Humor",
            mlOdds: "5-2",
            foalYear: 2023,
          },
        ],
      },
      predictions: null,
      results: null,
    },
    "Classic Legacy",
    { date: "2026-12-26", code: "gallops", tz: "America/Chicago", track: "oaklawn-park", race: 7, country: "us" },
  );
  assert.ok(card);
  const merged = entryFromRace(entered, card);
  assert.equal(merged.jockey, "R Rafael");
  assert.equal(merged.distance, "6 furlongs");
  assert.equal(merged.surface, "dirt");
  assert.equal(merged.raceClass, "Maiden");
  assert.equal(merged.purse, "$100,000");
  assert.equal(merged.claimingPrice, "$50,000");
  assert.equal(merged.fieldSize, 8);
  assert.equal(merged.odds, "5-2");
  assert.equal(merged.weight, "122");
  assert.equal(history?.sex, "colt");
  assert.equal(history?.foalYear, 2023);
  assert.equal(history?.damSire, "Distorted Humor");
  assert.equal(card?.damSire, "Distorted Humor");
  assert.equal(card?.sex, "colt");
});

test("history values win over the race card, and unknown card fields stay blank", () => {
  const history = parseHorseHistory({
    races: [
      {
        date: "2026-12-20",
        track: "Delta Downs",
        raceNumber: 2,
        status: "entered",
        distance: "1 mile",
        surface: "dirt",
        jockey: "A Rider",
        purse: 20000,
      },
    ],
  });
  const entered = enteredRaces(history)[0];
  assert.ok(entered);
  const merged = mergeEnteredEntry(
    {
      status: "Entered",
      date: entered.date,
      track: entered.track,
      raceNumber: entered.raceNumber,
      distance: entered.distance,
      surface: entered.surface,
      post: "",
      jockey: entered.jockey,
      trainer: entered.trainer,
      purse: entered.purse,
    },
    entered,
    { distance: "6 furlongs", surface: "turf", jockey: "Other Rider", purse: "$99,000", morningLine: "", weight: "" },
  );
  assert.equal(merged.distance, "1 mile");
  assert.equal(merged.surface, "dirt");
  assert.equal(merged.jockey, "A Rider");
  assert.equal(merged.purse, "$20,000");
  assert.equal(merged.odds, "");
  assert.equal(merged.weight, "");
});
