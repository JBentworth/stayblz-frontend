/** Race-entry and starter payloads keep pedigree, sex, and identity fields. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { boardPedigree, parseBoard, parseEntry } from "../src/claim-game/parse.ts";
import { formatHorsePedigree } from "../src/horses/horsePedigree.ts";
import { formatRaceSexRestriction } from "../src/components/stayblz-data/raceSexRestriction.ts";
import { readRunnerCard, pedigreeLine } from "../src/components/stayblz-data/runnerSheet.tsx";

test("camelCase race entries keep name, sex, and Sire x Dam (Dam Sire)", () => {
  const entry = parseEntry({
    id: "entry-1",
    horseName: "Hot Filly",
    sire: "Into Mischief",
    dam: "Sample Dam",
    damSire: "Tapit",
    sex: "filly",
    track: "Gulfstream Park",
    raceNumber: "4",
    raceDate: "2026-12-26",
    claimingPrice: 16000,
  });
  assert.ok(entry);
  assert.equal(entry!.horseName, "Hot Filly");
  assert.equal(entry!.sire, "Into Mischief");
  assert.equal(entry!.dam, "Sample Dam");
  assert.equal(entry!.damSire, "Tapit");
  assert.equal(entry!.sex, "filly");
  assert.equal(boardPedigree(entry!), "Into Mischief x Sample Dam (Tapit)");
});

test("snake_case and nested horse payloads do not drop pedigree or sex", () => {
  const snake = parseEntry({
    entry_id: "entry-2",
    horse_name: "Bay Mare",
    sire: "Curlin",
    dam: "Quiet Dam",
    dam_sire: "Storm Cat",
    sex: "m",
    track_name: "Gulfstream Park",
    race_number: 7,
    race_date: "2026-12-26",
    claiming_price: 20000,
  });
  assert.ok(snake);
  assert.equal(snake!.horseName, "Bay Mare");
  assert.equal(snake!.damSire, "Storm Cat");
  assert.equal(snake!.track, "Gulfstream Park");
  assert.equal(boardPedigree(snake!), "Curlin x Quiet Dam (Storm Cat)");

  const nested = parseEntry({
    id: "entry-3",
    horse: { name: "Nested Colt", sire: "Gun Runner", dam: "Fast Dam", damSire: "Pioneerof the Nile" },
    sex: "c",
    track: "Gulfstream Park",
    raceNumber: "2",
    raceDate: "2026-12-26",
  });
  assert.ok(nested);
  assert.equal(nested!.horseName, "Nested Colt");
  assert.equal(nested!.sire, "Gun Runner");
  assert.equal(nested!.dam, "Fast Dam");
  assert.equal(nested!.damSire, "Pioneerof the Nile");
});

test("a missing dam sire keeps Sire x Dam and junk rows do not stall the board", () => {
  const partial = parseEntry({
    horseName: "No Dam Sire",
    sire: "Tapit",
    dam: "Stormy Sunday",
    track: "Gulfstream Park",
    raceDate: "2026-12-26",
  });
  assert.ok(partial);
  assert.equal(boardPedigree(partial!), "Tapit x Stormy Sunday");

  const started = Date.now();
  const board = parseBoard({
    entries: [
      { horseName: "Kept Horse", sire: "Tapit", dam: "Dam", damSire: "Storm Cat" },
      null,
      "not-an-entry",
      { sire: "No Name" },
      { horse_name: "Snake Horse", dam_sire: "Medaglia d'Oro", sire: "Into Mischief", dam: "Songbird" },
    ],
    totalEntries: 5,
  });
  assert.ok(board);
  assert.equal(board!.orderedEntries.length, 2);
  assert.equal(boardPedigree(board!.orderedEntries[1]!), "Into Mischief x Songbird (Medaglia d'Oro)");
  assert.equal(Date.now() - started < 250, true);
  assert.equal(parseEntry(null), null);
  assert.equal(parseEntry("Hot Filly"), null);
  assert.equal(parseBoard("nope"), null);
});

test("starter cards read camelCase and snake_case without dropping pedigree", () => {
  const camel = readRunnerCard({
    number: 3,
    name: "Gulfstream Filly",
    sire: "Into Mischief",
    dam: "Sample Dam",
    damSire: "Tapit",
    sex: "F",
    jockey: "Irad Ortiz",
    trainer: "Todd Pletcher",
  });
  assert.equal(camel.name, "Gulfstream Filly");
  assert.equal(camel.damSire, "Tapit");
  assert.equal(pedigreeLine(camel), "Into Mischief x Sample Dam (Tapit)");

  const snake = readRunnerCard({
    program_number: 5,
    horse_name: "Gulfstream Mare",
    sire: "Curlin",
    dam: "Quiet Dam",
    dam_sire: "Storm Cat",
    morning_line: "5-2",
    post_position: 5,
    weight_lbs: 122,
  });
  assert.equal(snake.number, 5);
  assert.equal(snake.name, "Gulfstream Mare");
  assert.equal(snake.damSire, "Storm Cat");
  assert.equal(snake.post, "5");
  assert.equal(pedigreeLine(snake), "Curlin x Quiet Dam (Storm Cat)");

  const missing = readRunnerCard({ name: "Bare Starter", sire: "Tapit", dam: "Stormy Sunday" });
  assert.equal(pedigreeLine(missing), "Tapit x Stormy Sunday");
  assert.equal(readRunnerCard(null).name, null);
  assert.equal(formatHorsePedigree(readRunnerCard({})), "");
});

test("meeting race payloads keep sex restriction fields the pill helper reads", () => {
  const meetingRace = {
    number: 4,
    name: "Allowance Optional Claiming",
    purse: 59000,
    sex_restriction: "F",
    conditions: "FOR THREE YEAR OLDS AND UPWARD",
  };
  assert.equal(formatRaceSexRestriction(meetingRace), "Fillies");
  assert.equal(
    formatRaceSexRestriction({
      number: 5,
      name: "Gulfstream Allowance",
      conditions: "FOR FILLIES AND MARES THREE YEARS OLD AND UPWARD",
    }),
    "Fillies & Mares",
  );
});
