import { test } from "node:test";
import assert from "node:assert/strict";
import { arrowRaceStep, cardRaceNumbers, meetingRaceNumbers, raceNavState } from "../src/components/stayblz-data/raceCardNav.ts";
import type { Meeting, RaceWhere } from "../src/components/stayblz-data/formfavApi.ts";

test("SB-089: card race numbers are sorted, unique and drop missing numbers", () => {
  assert.deepEqual(cardRaceNumbers([3, 1, null, 2, 1, undefined, 0, -4, 2.5]), [1, 2, 3]);
  assert.deepEqual(cardRaceNumbers([]), []);
});

test("SB-089: Race 1 has no previous, the last race has no next, middle races have both", () => {
  const card = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  assert.deepEqual(raceNavState(card, 1), { position: 1, total: 9, prev: null, next: 2 });
  assert.deepEqual(raceNavState(card, 2), { position: 2, total: 9, prev: 1, next: 3 });
  assert.deepEqual(raceNavState(card, 9), { position: 9, total: 9, prev: 8, next: null });
});

test("SB-089: cards with skipped race numbers step to the neighbouring race on the card", () => {
  const card = [9, 2, 5];
  assert.deepEqual(raceNavState(card, 5), { position: 2, total: 3, prev: 2, next: 9 });
  assert.deepEqual(raceNavState(card, 2), { position: 1, total: 3, prev: null, next: 5 });
});

test("SB-089: a standalone race, a one-race card, an unknown card or a race not on the card hides the bar", () => {
  assert.equal(raceNavState(null, 1), null);
  assert.equal(raceNavState(undefined, 1), null);
  assert.equal(raceNavState([1], 1), null);
  assert.equal(raceNavState([1, 2, 3], 7), null);
});

const meeting = (over: Partial<Meeting>): Meeting => ({
  date: "2026-12-27",
  raceCode: "gallops",
  timezone: "America/Los_Angeles",
  track: "Santa Anita Park",
  slug: "santa-anita-park",
  country: "us",
  abandoned: false,
  races: [4, 1, 3, 2].map((number) => ({ number, name: null, distance: null, raceClass: null, abandoned: false, startTime: null, timezone: null, runners: null })),
  ...over,
});
const where: RaceWhere = { date: "2026-12-27", code: "gallops", tz: "America/Los_Angeles", track: "santa-anita-park", race: 1, country: "us" };

test("SB-089: the card lookup finds the race's own meeting and returns its races in order", () => {
  const meetings = [
    meeting({ slug: "del-mar", track: "Del Mar", races: [] }),
    meeting({ date: "2026-12-26" }),
    meeting({ raceCode: "harness" }),
    meeting({}),
  ];
  assert.deepEqual(meetingRaceNumbers(meetings, where), [1, 2, 3, 4]);
  assert.equal(meetingRaceNumbers(meetings, { ...where, track: "gulfstream" }), null);
  assert.equal(meetingRaceNumbers([], where), null);
});

test("SB-089: arrow keys step races unless focus is in a field or a modifier is held", () => {
  assert.equal(arrowRaceStep("ArrowRight", null), 1);
  assert.equal(arrowRaceStep("ArrowLeft", null), -1);
  assert.equal(arrowRaceStep("ArrowUp", null), 0);
  assert.equal(arrowRaceStep("ArrowRight", { tagName: "INPUT" }), 0);
  assert.equal(arrowRaceStep("ArrowLeft", { tagName: "TEXTAREA" }), 0);
  assert.equal(arrowRaceStep("ArrowLeft", { tagName: "SELECT" }), 0);
  assert.equal(arrowRaceStep("ArrowRight", { tagName: "DIV", isContentEditable: true }), 0);
  assert.equal(arrowRaceStep("ArrowRight", { tagName: "BUTTON" }), 1);
  assert.equal(arrowRaceStep("ArrowRight", null, { metaKey: true }), 0);
  assert.equal(arrowRaceStep("ArrowLeft", null, { shiftKey: true }), 0);
});
