import assert from "node:assert/strict";
import { test } from "node:test";
import { finishSpoken, parseHorseHistory } from "../src/share/horseHistory.ts";
import { parseRaceChart } from "../src/share/horseChartParse.ts";
import { horseSexLabel } from "../src/share/horseDisplay.ts";

test("horse page history helpers spell finishes and keep racing sexes", () => {
  assert.equal(horseSexLabel("colt"), "Colt");
  assert.equal(horseSexLabel("mare"), "Mare");
  assert.equal(horseSexLabel("ridgling"), "Ridgling");
  assert.equal(horseSexLabel("gelding"), "Gelding");
  const history = parseHorseHistory({
    races: [
      { date: "2026-12-18", track: "Oaklawn Park", raceNumber: 10, finish: 3, fieldSize: 12 },
      { date: "2026-11-01", track: "Churchill Downs", raceNumber: 2, status: "scratched" },
    ],
  });
  assert.equal(finishSpoken(history!.races[0]!), "Finished 3rd of 12");
  assert.equal(finishSpoken(history!.races[1]!), "Scratched");
  const chart = parseRaceChart({
    runners: [{ position: 1, horseName: "Alpha", margin: "1", startingPrice: "5/2", jockeyName: "J" }],
  });
  assert.equal(chart?.runners[0]?.name, "Alpha");
  assert.equal(chart?.runners[0]?.jockey, "J");
});
