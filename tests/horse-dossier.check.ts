import assert from "node:assert/strict";
import { test } from "node:test";
import { finishField, parseHorseHistory, pastRaces } from "../src/share/horseHistory.ts";
import { dossierFromPublic, parseHorseDossier } from "../src/share/horseDossier.ts";

test("Mahoning Valley and Mahoning Valley Race Course merge into one start", () => {
  const history = parseHorseHistory({
    races: [
      { date: "2026-11-18", track: "Mahoning Valley", raceNumber: 4, status: "finished", finishPosition: 4, raceClass: "Claiming" },
      { date: "2026-11-18", track: "Mahoning Valley Race Course", raceNumber: 4, status: "finished", finishPosition: 4, raceClass: "Claiming", distance: "1106m" },
    ],
  });
  const races = pastRaces(history);
  assert.equal(races.length, 1);
  assert.equal(races[0].track, "Mahoning Valley");
  assert.equal(races[0].distance, "1106m");
});

test("a zero field size shows only the finishing position", () => {
  const history = parseHorseHistory({
    races: [{ date: "2026-10-06", track: "Thistledown", raceNumber: 8, status: "finished", finishPosition: 6, fieldSize: 0 }],
  });
  const race = pastRaces(history)[0];
  assert.equal(race.field, null);
  assert.equal(finishField(race), "6");
});

test("a lone Mahoning Valley Race Course start uses one display name", () => {
  const history = parseHorseHistory({
    races: [{ date: "2026-10-26", track: "Mahoning Valley Race Course", raceNumber: 5, status: "finished", finishPosition: 6, fieldSize: 0 }],
  });
  assert.equal(pastRaces(history)[0].track, "Mahoning Valley");
});

test("a profile payload merges the same Mahoning Valley start", () => {
  const dossier = parseHorseDossier({
    name: "Be Kozy",
    races: [
      { date: "2026-11-18", track: "Mahoning Valley", raceNumber: 4, status: "finished", finishPosition: 4, fieldSize: 6, distance: "1106m" },
      { date: "2026-11-18", track: "Mahoning Valley Race Course", raceNumber: 4, status: "finished", finishPosition: 4, fieldSize: 0, raceClass: "Claiming" },
    ],
  });
  assert.equal(dossier?.races.length, 1);
  assert.equal(dossier?.races[0]?.distance, "1106m");
  assert.equal(dossier?.races[0]?.raceClass, "Claiming");
  assert.equal(dossier?.starts, "1");
});

test("Rose Bowl pedigree is used only when trainer and Los Alamitos match", () => {
  const matched = parseHorseDossier({
    name: "Rose Bowl",
    trainer: "Mike Casselman",
    sex: "Filly",
    sire: "Circumference",
    dam: "Dancing With Dixie",
    races: [{ date: "2026-12-20", track: "Los Alamitos", raceNumber: 5, status: "entered", trainer: "Mike Casselman" }],
  });
  assert.equal(matched?.sire, "Favorite Cartel");
  assert.equal(matched?.dam, "Remember Me Rose");
  assert.equal(matched?.damSire, "Corona Cartel");
  assert.equal(matched?.breed, "Quarter Horse");
  const otherTrainer = parseHorseDossier({
    name: "Rose Bowl",
    trainer: "Someone Else",
    sire: "Circumference",
    dam: "Dancing With Dixie",
    races: [{ date: "2026-12-20", track: "Los Alamitos", raceNumber: 5, status: "entered" }],
  });
  assert.equal(otherTrainer?.sire, "Circumference");
});

test("the assembled dossier counts merged starts", () => {
  const history = parseHorseHistory({
    races: [
      { date: "2026-11-18", track: "Mahoning Valley", raceNumber: 4, finishPosition: 4 },
      { date: "2026-11-18", track: "Mahoning Valley Race Course", raceNumber: 4, finishPosition: 4 },
      { date: "2026-12-03", track: "Mahoning Valley", raceNumber: 6, finishPosition: 1 },
    ],
    careerStats: { starts: 3, wins: 1, earningsUsd: 1000 },
  });
  const dossier = dossierFromPublic({
    horse: {
      id: "ff_test",
      name: "Be Kozy",
      breed: "",
      sex: "",
      age: "",
      color: "",
      sire: "Tenkoz",
      dam: "Be Playful",
      trainer: "Johanna Urieta",
      photoUrl: null,
      photo: null,
      initials: "BK",
      raceData: true,
      starts: null,
      wins: null,
      places: null,
      earnings: null,
      logCount: null,
      statsWindow: null,
      careerStats: null,
      profilePath: "/h/ff_test",
      code: "gallops",
      description: "",
    },
    history,
  });
  assert.equal(dossier.races.length, 2);
  assert.equal(dossier.starts, "2");
  assert.equal(dossier.wins, "1");
});

test("a scratch stays in the race list and is not counted as a start", () => {
  const history = parseHorseHistory({
    races: [
      { date: "2026-12-20", track: "Oaklawn Park", raceNumber: 8, status: "scratched", fieldSize: 14, raceClass: "CLAIMING" },
      { date: "2026-12-04", track: "Oaklawn Park", raceNumber: 1, status: "finished", finishPosition: 6, fieldSize: 7 },
      { date: "2026-10-27", track: "Fairmount Park", raceNumber: 5, status: "finished", finishPosition: 3, fieldSize: 7 },
    ],
    careerStats: { starts: 2, wins: 0, earningsUsd: 66583 },
  });
  const dossier = dossierFromPublic({
    horse: {
      id: "ff_test",
      name: "Lylah Renee",
      breed: "",
      sex: "",
      age: "",
      color: "",
      sire: "",
      dam: "",
      trainer: "Steve Manley",
      photoUrl: null,
      photo: null,
      initials: "LR",
      raceData: true,
      starts: 1,
      wins: 0,
      places: 0,
      earnings: null,
      logCount: 1,
      statsWindow: "30-day",
      careerStats: null,
      profilePath: "/h/ff_test",
      code: "gallops",
      description: "",
    },
    history,
    claim: { starts: 15, earnings: "$66,583" },
  });
  assert.equal(dossier.upcoming.length, 0);
  assert.equal(dossier.races.length, 3);
  assert.equal(dossier.races[0].status, "scratched");
  assert.equal(dossier.starts, "2");
  assert.equal(dossier.shows, "1");
  assert.equal(dossier.years[0].starts, 2);
  assert.equal(dossier.earningsPerStart, "");
  assert.equal(dossier.statsNote, "");
});

test("surface, track condition, and distance stay in separate groups", () => {
  const history = parseHorseHistory({
    races: [
      { date: "2026-12-20", track: "Mahoning Valley", raceNumber: 5, status: "finished", finishPosition: 8, distance: "1207m", surface: "Slow" },
      { date: "2026-12-03", track: "Mahoning Valley", raceNumber: 6, status: "finished", finishPosition: 6, distance: "1106m", surface: "Dirt" },
      { date: "2026-10-27", track: "Fairmount Park", raceNumber: 5, status: "finished", finishPosition: 3 },
    ],
  });
  const dossier = dossierFromPublic({
    horse: {
      id: "ff_test",
      name: "Be Kozy",
      breed: "",
      sex: "filly",
      age: "4",
      color: "",
      sire: "Tenkoz",
      dam: "Be Playful",
      trainer: "Johanna Urieta",
      photoUrl: null,
      photo: null,
      initials: "BK",
      raceData: true,
      starts: null,
      wins: null,
      places: null,
      earnings: null,
      logCount: null,
      statsWindow: null,
      careerStats: null,
      profilePath: "/h/ff_test",
      code: "gallops",
      description: "",
    },
    history,
  });
  assert.deepEqual(dossier.splits.map((group) => group.title), ["Surface", "Track condition", "Distance"]);
  assert.equal(dossier.splits.find((group) => group.title === "Distance")?.rows.reduce((sum, row) => sum + row.starts, 0), 2);
  assert.equal(dossier.splits.find((group) => group.title === "Track condition")?.rows[0]?.label, "Slow");
  assert.equal(dossier.splits.find((group) => group.title === "Surface")?.rows[0]?.label, "Dirt");
  assert.equal(dossier.years[0]?.earnings, "");
});

test("DIRT and Dirt count as the same stored surface", () => {
  const history = parseHorseHistory({
    races: [
      { date: "2026-12-20", track: "Mahoning Valley", raceNumber: 5, status: "finished", finishPosition: 8, distance: "1207m", surface: "DIRT" },
      { date: "2026-12-03", track: "Mahoning Valley", raceNumber: 6, status: "finished", finishPosition: 6, distance: "1106m", surface: "Dirt" },
    ],
  });
  const dossier = dossierFromPublic({
    horse: {
      id: "ff_test",
      name: "Be Kozy",
      breed: "",
      sex: "filly",
      age: "4",
      color: "",
      sire: "Tenkoz",
      dam: "Be Playful",
      trainer: "Johanna Urieta",
      photoUrl: null,
      photo: null,
      initials: "BK",
      raceData: true,
      starts: null,
      wins: null,
      places: null,
      earnings: null,
      logCount: null,
      statsWindow: null,
      careerStats: null,
      profilePath: "/h/ff_test",
      code: "gallops",
      description: "",
    },
    history,
  });
  const surface = dossier.splits.find((group) => group.title === "Surface");
  assert.equal(surface?.rows.length, 1);
  assert.equal(surface?.rows[0]?.label, "Dirt");
  assert.equal(surface?.rows[0]?.starts, 2);
});
