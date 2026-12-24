import assert from "node:assert/strict";
import { test } from "node:test";
import { finishSpoken, parseHorseHistory, resolveHeaderStats } from "../src/share/horseHistory.ts";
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
  const paired = parseHorseHistory({
    sex: "stallion",
    formfavCareer: { runnerId: "1", sex: "stallion", starts: 32, wins: 5, places: 3, shows: 5, sire: "Bolt Doro", dam: "Street Love" },
    races: [
      {
        date: "2026-12-18",
        track: "Oaklawn Park",
        raceNumber: 10,
        finish: 3,
        fieldSize: 12,
        chartPath: "/api/public/racing-horses/history/chart?code=gallops&name=Chiringo&date=2026-12-18&track=Oaklawn%20Park&race=10",
        chart: {
          date: "2026-12-18",
          track: "Oaklawn Park",
          raceNumber: 10,
          finishOrder: [{ finish: 3, name: "Chiringo", margin: "1.5", odds: "13/2", jockey: "Amir Mendoza" }],
        },
      },
    ],
  });
  assert.equal(paired?.sex, "stallion");
  assert.equal(paired?.races[0]?.chartPath.includes("history/chart"), true);
  const fromBackend = parseRaceChart({
    date: "2026-12-18",
    track: "Oaklawn Park",
    raceNumber: 10,
    fieldSize: 12,
    finishOrder: [
      { finish: 1, name: "Fast Horse", margin: null, odds: "2/1", jockey: "A Rider" },
      { finish: 3, name: "Chiringo", margin: "1.5", odds: "13/2", jockey: "Amir Mendoza" },
    ],
    horse: { finish: 3, name: "Chiringo", margin: "1.5", odds: "13/2", jockey: "Amir Mendoza" },
    source: "results_archive",
  });
  assert.equal(fromBackend?.runners.length, 2);
  assert.equal(fromBackend?.runners[1]?.name, "Chiringo");
  assert.equal(fromBackend?.field, 12);
});

test("flagged horse header starts use the loaded race list", () => {
  const history = parseHorseHistory({
    careerStats: { starts: 32, wins: 5, places: 3, shows: 5, earnings: 411622 },
    races: Array.from({ length: 34 }, (_, index) => ({
      date: `2026-11-${String((index % 28) + 1).padStart(2, "0")}`,
      track: "Oaklawn Park",
      raceNumber: index + 1,
      finish: 3,
      fieldSize: 12,
    })),
  });
  const horse = { starts: 24, wins: 5, earnings: "$411,622", statsWindow: "career" as const, careerStats: history?.careerStats ?? null };
  const before = resolveHeaderStats(horse, null, { starts: 24, wins: 5, places: 3, shows: 5, earnings: "$411,622", record: "24 sts" }, { preferLoadedHistory: true });
  const after = resolveHeaderStats(horse, history, { starts: 24, wins: 5, places: 3, shows: 5, earnings: "$411,622", record: "24 sts" }, { preferLoadedHistory: true });
  assert.equal(before.starts, "24");
  assert.equal(after.starts, "34");
  assert.equal(after.wins, "0");
  assert.equal(after.source, "log");
});

test("a short race log does not replace a fuller career record", () => {
  const history = parseHorseHistory({
    careerStats: { starts: 14, wins: 5, places: 2, shows: 0, earnings: 297628 },
    races: [
      { date: "2026-12-24", track: "Parx", raceNumber: 1, status: "entered", fieldSize: 9 },
      { date: "2026-12-07", track: "Parx", raceNumber: 4, status: "finished", finishPosition: 4, fieldSize: 7 },
      { date: "2026-11-19", track: "Parx", raceNumber: 4, status: "finished", finishPosition: 4, fieldSize: 6 },
    ],
  });
  const horse = { starts: 14, wins: 5, earnings: "$297,628", statsWindow: "career" as const, careerStats: history?.careerStats ?? null };
  const stats = resolveHeaderStats(horse, history, null, { preferLoadedHistory: true });
  assert.equal(stats.starts, "14");
  assert.equal(stats.wins, "5");
  assert.equal(stats.earnings, "$297,628");
  assert.equal(stats.logCount, 2);
  assert.equal(stats.source, "career");
});
