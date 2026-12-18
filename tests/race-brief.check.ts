import assert from "node:assert/strict";
import test from "node:test";
import { parseResult } from "../src/ai/contract.ts";
import { raceBriefingBody, raceContext } from "../src/ai/raceBrief.ts";

test("a race row with track, date, and race number is enough to brief", () => {
  const context = raceContext({
    race: "Maiden Claiming",
    raceNumber: "1",
    track: "Remington Park",
    date: "2026-12-18",
    distance: "6f",
    raceClass: "Maiden Claiming",
    runners: "8",
    source: "entries-results",
  });
  assert.ok(context);
  assert.equal(context.horseName, "");
  assert.equal(context.mode, "pre_race");
  assert.deepEqual(raceBriefingBody(context), {
    trackName: "Remington Park",
    raceDate: "2026-12-18",
    raceNumber: 1,
    mode: "pre_race",
    form: { raceName: "Maiden Claiming", distance: "6f", raceClass: "Maiden Claiming", runners: 8 },
  });
});

test("a named horse is sent, and a name longer than 80 characters is left off", () => {
  const named = raceContext({ horse: "Papered Mare", raceNumber: "3", track: "Los Alamitos", date: "2026-12-20T18:00:00Z", mode: "post_race" });
  assert.equal(named?.horseName, "Papered Mare");
  assert.equal(named?.raceDate, "2026-12-20");
  assert.equal(named?.mode, "post_race");
  assert.equal(raceBriefingBody(named!).horseName, "Papered Mare");
  const longName = raceContext({ horse: "x".repeat(81), raceNumber: "1", track: "Remington Park", date: "2026-12-18" });
  assert.equal(longName?.horseName, "");
  assert.equal("horseName" in raceBriefingBody(longName!), false);
});

test("a missing track, date, or race number does not invent a race", () => {
  assert.equal(raceContext({ race: "Maiden Claiming", track: "Remington Park", date: "2026-12-18" }), null);
  assert.equal(raceContext({ raceNumber: "1", date: "2026-12-18" }), null);
  assert.equal(raceContext({ raceNumber: "1", track: "Remington Park", date: "not-a-date" }), null);
  assert.equal(raceContext({ raceNumber: "0", track: "Remington Park", date: "2026-12-18" }), null);
});

test("the race briefing response shows the briefing, angles, and what was not checked", () => {
  const result = parseResult({
    headline: "Remington Park, race 1",
    briefing: "Maiden Claiming is the race on the card.",
    angles: ["Eight runners were on the card"],
    notChecked: ["no horse was named"],
  });
  assert.equal(result?.title, "Remington Park, race 1");
  assert.equal(result?.summary, "Maiden Claiming is the race on the card.");
  assert.deepEqual(result?.bullets, ["Eight runners were on the card"]);
  assert.deepEqual(result?.warnings, ["no horse was named"]);
});
