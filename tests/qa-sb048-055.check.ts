import assert from "node:assert/strict";
import test from "node:test";
import { weightLabel } from "../src/components/stayblz-data/runnerSheet.tsx";
import { formatPersonName } from "../src/share/personName.ts";
import { racingAgeFromFoaled } from "../src/share/racingAge.ts";
import { friendlySourceList, friendlySourceName } from "../src/share/sourceLabel.ts";
import { isoDateInput, orderedDateRange } from "../src/components/racing/dateInput.ts";
import { activeRunnerCount, normalizeRaceDetail, placingMargin, placingStartingPrice } from "../src/components/stayblz-data/raceDetailParse.ts";
import { bestWinningCondition, careerBestLine, laterDay } from "../src/components/stayblz-data/personStats.ts";
import { dedupeStakes, parseStakes } from "../src/horses/careerSummary.ts";
import { enteredRaces, openUpcoming, parseHorseHistory } from "../src/share/horseHistory.ts";

test("FormFav kilogram weights display as pounds", () => {
  assert.equal(weightLabel("56"), "123 lb");
  assert.equal(weightLabel("56.5"), "125 lb");
  assert.equal(weightLabel("122"), "122 lb");
  assert.equal(weightLabel("122 lb"), "122 lb");
});

test("generational suffixes stay III and II", () => {
  assert.equal(formatPersonName("William Antongeorgi Iii"), "William Antongeorgi III");
  assert.equal(formatPersonName("James Julian Ii Gonzales"), "James Julian II Gonzales");
  assert.equal(formatPersonName("John Smith Jr."), "John Smith Jr.");
  assert.equal(formatPersonName("V. Castellano"), "V. Castellano");
  assert.equal(formatPersonName("X. Prat"), "X. Prat");
});

test("racing age uses the foaling year on January 1", () => {
  assert.equal(racingAgeFromFoaled("2024-02-25", 2027), 3);
  assert.equal(racingAgeFromFoaled(2024, 2026), 2);
});

test("raw source keys become readable labels", () => {
  assert.equal(friendlySourceName("formfav"), "Stayblz Racing Data");
  assert.equal(friendlySourceName("sporting_life"), "Sporting Life");
  assert.equal(friendlySourceList(["formfav", "sporting_life", "formfav"]), "Stayblz Racing Data, Sporting Life");
});

test("workout dates stay YYYY-MM-DD and ranges stay ordered", () => {
  assert.equal(isoDateInput("2026-12-01"), "2026-12-01");
  assert.equal(isoDateInput("12/01/2026"), "2026-12-01");
  assert.deepEqual(orderedDateRange("2026-12-31", "2026-12-01"), { from: "2026-12-01", to: "2026-12-31" });
});

test("race results read margin and starting price aliases, and scratched runners leave the count", () => {
  assert.equal(placingMargin({ beaten_margin: "1.5" }), "1.5");
  assert.equal(placingStartingPrice({ starting_price: "4.2" }), 4.2);
  assert.equal(placingStartingPrice({ odds: "5/2" }), 3.5);
  assert.equal(activeRunnerCount([{ scratched: false }, { scratched: true }, { scratched: false }], 9), 2);
  const detail = normalizeRaceDetail({
    form: { runners: [{ scratched: false }, { scratched: true }], numberOfRunners: 9 },
    results: { placings: [{ margin: null, startingPrice: null, sp: 6.4, beatenMargin: "Nose" }] },
  });
  assert.equal(detail.form.numberOfRunners, 1);
  assert.equal(detail.results?.placings?.[0] && (detail.results.placings[0] as { margin: string }).margin, "Nose");
  assert.equal(detail.results?.placings?.[0] && (detail.results.placings[0] as { startingPrice: number }).startingPrice, 6.4);
});

test("best surface needs a win, and the later last-ride date wins", () => {
  assert.equal(bestWinningCondition([{ condition: "Fast", starts: 3, wins: 0 }, { condition: "Soft", starts: 1, wins: 1 }]), "Soft");
  assert.equal(bestWinningCondition([{ condition: "Fast", starts: 3, wins: 0 }]), null);
  assert.match(careerBestLine({ bestCondition: "Fast", worstCondition: "Soft", conditions: [{ condition: "Fast", starts: 3, wins: 0 }] }) ?? "", /No winning surface/);
  assert.equal(laterDay("2026-12-26", "2026-12-30"), "2026-12-30");
});

test("stakes results drop duplicates and fill dates from the race log", () => {
  const rows = parseStakes(
    [
      { race: "Breeders' Cup Filly and Mare Sprint", track: "Churchill Downs", finish: 3 },
      { race: "Breeders' Cup Filly and Mare Sprint", track: "Churchill Downs", finish: 3 },
      { race: "Great Lady M. Stakes", track: "Los Alamitos", finish: 2, raceDate: "2018-07-21" },
    ],
    [{ raceName: "Breeders' Cup Filly and Mare Sprint", track: "Churchill Downs", finish: 3, raceDate: "2018-11-03" }],
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].date, "2018-11-03");
  assert.equal(dedupeStakes(rows).length, 2);
});

test("a finished race does not stay under upcoming entries", () => {
  const history = parseHorseHistory({
    upcoming: { date: "2020-12-31", track: "Turf Paradise", raceNumber: 4, status: "Entered" },
    races: [
      { date: "2020-12-31", track: "Turf Paradise", raceNumber: 4, finish: 1, status: "final" },
      { date: "2020-12-20", track: "Turf Paradise", raceNumber: 2, status: "entered" },
    ],
  });
  assert.equal(openUpcoming(history), null);
  assert.equal(enteredRaces(history).length, 0);
});
