import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHorseHistory } from "../src/share/horseHistory.ts";
import { viewFromPublicHorse, viewFromRacingHorse } from "../src/components/horses/communityHorseModel.ts";
import type { HorseSharePreview } from "../src/share/horseLinks.ts";

const horse = (partial: Partial<HorseSharePreview> = {}): HorseSharePreview => ({
  id: "ff_classic",
  name: "Classic Legacy (KY)",
  breed: "Thoroughbred",
  sex: "Gelding",
  age: "5 yrs",
  color: "Bay",
  sire: "Into Mischief",
  dam: "Distorted Legacy",
  trainer: "Cipriano Contreras",
  photoUrl: null,
  photo: null,
  initials: "CL",
  raceData: true,
  starts: 4,
  wins: 1,
  places: 1,
  earnings: null,
  logCount: 4,
  statsWindow: "career",
  careerStats: { starts: 4, wins: 1, places: 2, earnings: "$48,200" },
  profilePath: "/h/ff_classic",
  code: "gallops",
  description: "",
  ...partial,
});

test("community horse stats use real starts, wins, and career earnings", () => {
  const history = parseHorseHistory({
    careerStats: { starts: 4, wins: 1, earningsUsd: 48200 },
    races: [
      { date: "2026-11-02", track: "Churchill Downs", raceNumber: 4, finish: 1, fieldSize: 8, purse: 90000, earningsUsd: 54000, raceClass: "Allowance" },
      { date: "2026-10-11", track: "Keeneland", raceNumber: 7, finish: 2, fieldSize: 9, purse: 80000, raceClass: "Allowance" },
      { date: "2026-09-01", track: "Ellis Park", raceNumber: 3, finish: 3, fieldSize: 7, purse: 40000 },
      { date: "2026-08-01", track: "Ellis Park", raceNumber: 8, finish: 5, fieldSize: 8, purse: 30000 },
    ],
  });
  const view = viewFromPublicHorse({
    horse: horse(),
    history,
    claim: null,
    claimPedigree: { sire: "", dam: "", damSire: "Distorted Humor" },
    claimSex: "",
    card: null,
    workouts: [],
  });
  assert.equal(view.starts, 4);
  assert.equal(view.record, "1-1-1");
  assert.equal(view.winRate, "25%");
  assert.equal(view.earnings, "$48,200");
  assert.equal(view.inTheMoney, 75);
  assert.equal(view.races[0]?.earnings, "$54,000");
  assert.equal(view.races[1]?.earnings, "—");
  assert.notEqual(view.races[1]?.earnings, "$80,000");
  assert.equal(view.about, "");
});

test("unknown earnings and a zero-start horse stay blank instead of invented figures", () => {
  const view = viewFromPublicHorse({
    horse: horse({ starts: null, wins: null, earnings: null, careerStats: null, age: "", sex: "", color: "", sire: "", dam: "", trainer: "" }),
    history: parseHorseHistory({ races: [], upcoming: { status: "entered", track: "Oaklawn Park", raceNumber: 7, date: "2026-12-26" } }),
    claim: null,
    claimPedigree: { sire: "", dam: "", damSire: "" },
    claimSex: "",
    card: null,
    workouts: [],
  });
  assert.equal(view.starts, null);
  assert.equal(view.record, "—");
  assert.equal(view.winRate, "—");
  assert.equal(view.earnings, "—");
  assert.equal(view.inTheMoney, null);
  assert.equal(view.races.length, 0);
  assert.ok(view.upcoming.some((row) => row.label === "Track" && row.value === "Oaklawn Park"));
});

test("racing horse rows keep published earnings and leave missing earnings blank", () => {
  const view = viewFromRacingHorse({
    horse: {
      id: "h1",
      name: "Harbour Light",
      country: "IRE",
      foaled: 2019,
      sex: "mare",
      color: "Chestnut",
      sire: "Sea The Stars",
      dam: "Quiet Bay",
      damSire: "Galileo",
      breeder: "",
      breed: "thoroughbred",
    },
    stats: { starts: 2, wins: 1, places: 0, shows: 1, earnings: 12000, currency: "USD" },
    starts: [
      {
        runnerId: "r1",
        raceId: "race-1",
        dayId: "d1",
        date: "2026-10-05",
        track: "Santa Anita",
        trackCode: "SA",
        race: 5,
        raceName: "Allowance",
        type: "allowance",
        grade: null,
        status: "official",
        distance: "6.5f",
        surface: "dirt",
        horse: { id: "h1", name: "Harbour Light" },
        jockey: null,
        trainer: { id: "t1", name: "Tess Trainer", kind: "trainer" },
        owner: null,
        program: "3",
        scratched: false,
        finish: 1,
        lengths: null,
        odds: 4,
        earnings: 7200,
        field: 8,
      },
      {
        runnerId: "r2",
        raceId: "race-2",
        dayId: "d2",
        date: "2026-09-01",
        track: "Del Mar",
        trackCode: "DMR",
        race: 6,
        raceName: "",
        type: "claiming",
        grade: null,
        status: "official",
        distance: "6f",
        surface: "dirt",
        horse: { id: "h1", name: "Harbour Light" },
        jockey: null,
        trainer: null,
        owner: null,
        program: "1",
        scratched: false,
        finish: 3,
        lengths: null,
        odds: 8,
        earnings: null,
        field: 7,
      },
    ],
    history: [],
    workouts: [],
  });
  assert.equal(view.name, "Harbour Light (IRE)");
  assert.equal(view.earnings, "$12,000");
  assert.equal(view.races[0]?.earnings, "$7,200");
  assert.equal(view.races[1]?.earnings, "—");
  assert.equal(view.winRate, "50%");
});
