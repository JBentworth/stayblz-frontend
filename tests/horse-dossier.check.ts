import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHorseHistory, pastRaces } from "../src/share/horseHistory.ts";
import { dossierFromPublic } from "../src/share/horseDossier.ts";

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
    },
    history,
  });
  assert.equal(dossier.races.length, 2);
  assert.equal(dossier.starts, "2");
  assert.equal(dossier.wins, "1");
});
