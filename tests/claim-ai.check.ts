import assert from "node:assert/strict";
import { test } from "node:test";
import { claimExplain } from "../src/claim-game/claimAi.ts";
import { boardPedigree, parseEntry } from "../src/claim-game/parse.ts";

const party = {
  id: "party",
  valueEntryId: "value-row-1",
  horseName: "Party in the Army",
  sire: "Army Mule",
  dam: "Party Like Grandma",
  damSire: "Desert Party",
  claimingPrice: 55000,
  earningsUsd: 305231,
  whyValue: "own black type",
  managerNotes: "secret barn note",
  profilePath: "/h/ff_party?promptFollow=1",
  track: "Belmont Park",
  raceNumber: 9,
  raceDate: "2026-12-20",
};

test("the board name puts the parents in parentheses", () => {
  const entry = parseEntry(party);
  assert.ok(entry);
  assert.equal(boardPedigree(entry), "Army Mule × Party Like Grandma, by Desert Party");
});

test("claiming value is the AI request and the card facts stay off the body", () => {
  const entry = parseEntry(party);
  assert.ok(entry);
  const request = claimExplain(entry);
  assert.equal(request.endpoint, "/api/ai/claim-value");
  assert.equal(request.body.horseName, "Party in the Army");
  assert.equal(request.body.horseId, "ff_party");
  assert.equal(request.body.claimEntryId, "value-row-1");
  assert.equal(request.body.source, "claim-game");
  assert.equal(request.body.mode, undefined);
  assert.equal(request.body.form, undefined);
  assert.equal(request.body.notes, undefined);
  const packed = JSON.stringify(request.body);
  assert.equal(packed.includes("305231"), false);
  assert.equal(packed.includes("secret barn note"), false);
  assert.equal(packed.includes("own black type"), false);
  assert.equal(request.limit.includes("Draft for review"), true);
  assert.equal(request.limit.includes("$"), false);
});

test("a card without a profile still names the horse and does not invent a route", () => {
  const entry = parseEntry({ horseName: "Only a Name", sire: "Some Sire", claimingPrice: 8000 });
  assert.ok(entry);
  const request = claimExplain(entry);
  assert.equal(request.endpoint, "/api/ai/claim-value");
  assert.equal(request.body.horseId, undefined);
  assert.equal(request.body.horseName, "Only a Name");
  assert.equal(request.body.sire, undefined);
  assert.equal(JSON.stringify(request.body).includes("8000"), false);
});

test("a card with no horse name is not sent", () => {
  const entry = parseEntry({ horseName: "Named", id: "row" });
  assert.ok(entry);
  entry.horseName = " ";
  const request = claimExplain(entry);
  assert.equal(request.endpoint, "");
  assert.deepEqual(request.body, {});
});
