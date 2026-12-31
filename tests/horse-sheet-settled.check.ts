import assert from "node:assert/strict";
import { test } from "node:test";
import { fullerPersonName, splitsFromRaces, type HorseHistoryRace } from "../src/share/horseHistory.ts";

function race(partial: Partial<HorseHistoryRace>): HorseHistoryRace {
  return {
    id: partial.id ?? "r",
    date: "2026-12-09",
    track: "Turf Paradise",
    raceNumber: 3,
    status: "finished",
    finish: 1,
    field: 8,
    distance: "400y",
    surface: "DIRT",
    raceClass: "",
    raceType: "",
    breed: "",
    condition: "Fast",
    jockey: "Brandon Guevara",
    trainer: "",
    purse: "",
    claimingPrice: "",
    odds: "",
    rating: "",
    winnerTime: "",
    finalTime: "",
    chartUrl: "",
    replayUrl: "",
    source: "",
    video: null,
    chart: null,
    chartPath: "",
    earnings: "",
    ...partial,
  } as HorseHistoryRace;
}

test("splits use only finished starts and fold jockey name variants", () => {
  const splits = splitsFromRaces([
    race({ id: "a", finish: 1, jockey: "Brandon Guevara" }),
    race({ id: "b", finish: 7, jockey: "Brandon Mendez Guevara", track: "turf-paradise" }),
    race({ id: "c", status: "entered", finish: null, jockey: "Someone Else" }),
    race({ id: "d", status: "scratched", finish: null }),
  ], ["Brandon Mendez Guevara"]);
  assert.equal(splits.distances.length, 1);
  assert.equal(splits.distances[0].starts, 2);
  assert.equal(splits.distances[0].wins, 1);
  assert.equal(splits.tracks.length, 1);
  assert.equal(splits.tracks[0].label, "Turf Paradise");
  assert.equal(splits.jockeys.length, 1);
  assert.equal(splits.jockeys[0].label, "Brandon Mendez Guevara");
  assert.equal(splits.jockeys[0].places, 1);
});

test("a shorter jockey name displays as the fuller name with the same first and last name", () => {
  assert.equal(fullerPersonName("Brandon Guevara", ["Brandon Guevara", "Brandon Mendez Guevara"]), "Brandon Mendez Guevara");
  assert.equal(fullerPersonName("Cerapio Figueroa", ["Cerapio Figueroa", "Brandon Mendez Guevara"]), "Cerapio Figueroa");
});
