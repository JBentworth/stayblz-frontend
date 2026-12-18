import assert from "node:assert/strict";
import { test } from "node:test";
import { claimExplain } from "../src/claim-game/claimAi.ts";
import { OPTIONAL_CAUTION, parseEntry, sexLine } from "../src/claim-game/parse.ts";

const party = {
  id: "party",
  horseName: "Party in the Army",
  age: 3,
  sex: "colt",
  breedingFuture: "breeding_future",
  sire: "Army Mule",
  dam: "Party Like Grandma",
  damSire: "Desert Party",
  claimingPrice: 55000,
  isOptionalClaiming: true,
  track: "Belmont Park",
  raceNumber: 9,
  raceDate: "2026-12-20",
  postTimeLocal: "1:40 PM",
  postTimeZone: "MT",
  trainer: "Jeremiah C. Englehart",
  ownBlackType: true,
  ownBlackTypeText: "At 3: 3rd Mike Lee S",
  earningsUsd: 305231,
  recordLine: "11 sts: 3-5-3",
  whyValue: "own black type; career earnings on the card.",
  vetListChecked: false,
  salesChecked: true,
  vetChecked: true,
  standout: true,
  managerNotes: "secret barn note",
  profilePath: "/h/ff_party",
  scoutBrief: {
    id: "brief-1",
    summaryNotes: "Black type through the sire.",
    equibaseUrl: "https://www.equibase.com/profiles/Results.cfm?type=Horse&refno=1",
  },
};

test("a full card uses race briefing and only the card's facts", () => {
  const entry = parseEntry(party);
  assert.ok(entry);
  const request = claimExplain(entry);
  assert.equal(request.endpoint, "/api/ai/race-briefing");
  assert.equal(request.body.horseName, "Party in the Army");
  assert.equal(request.body.trackName, "Belmont Park");
  assert.equal(request.body.raceDate, "2026-12-20");
  assert.equal(request.body.raceNumber, 9);
  assert.equal(request.body.mode, "pre_race");
  const form = request.body.form as Record<string, unknown>;
  assert.equal(form.claimingPrice, 55000);
  assert.equal(form.earningsUsd, 305231);
  assert.equal(form.whyValue, "own black type; career earnings on the card.");
  assert.equal(form.sex, sexLine(entry));
  assert.equal(form.vetsListChecked, false);
  assert.equal(form.summaryNotes, "Black type through the sire.");
  assert.equal(form.optionalClaiming, true);
  const packed = JSON.stringify(request.body);
  assert.equal(packed.includes("secret barn note"), false);
  assert.equal(packed.includes("equibase"), false);
  assert.equal(packed.includes("/h/ff_party"), false);
  assert.equal(packed.includes(OPTIONAL_CAUTION), false);
  assert.equal(packed.includes("managerNotes"), false);
  assert.equal(request.limit.includes("Draft for review"), true);
  assert.equal(request.limit.includes("$"), false);
});

test("a card without a race number uses the sale brief and the same facts", () => {
  const entry = parseEntry({
    horseName: "Only a Name",
    sire: "Some Sire",
    dam: "Some Dam",
    claimingPrice: 8000,
    managerNotes: "do not send this note",
    scratched: false,
  });
  assert.ok(entry);
  const request = claimExplain(entry);
  assert.equal(request.endpoint, "/api/ai/sale-hip-analyze");
  assert.equal(request.body.horseName, "Only a Name");
  assert.equal(request.body.sire, "Some Sire");
  assert.equal(request.body.dam, "Some Dam");
  assert.equal(request.body.form, undefined);
  assert.equal(request.body.hipNumber, undefined);
  const notes = String(request.body.notes);
  assert.equal(notes.includes("Only a Name"), true);
  assert.equal(notes.includes("Some Sire"), true);
  assert.equal(notes.includes("$8,000"), true);
  assert.equal(notes.includes("do not send this note"), false);
  assert.equal(notes.includes("Scratched"), false);
  assert.equal(notes.includes("Use only these lines"), true);
  assert.equal(request.limit.includes("no track"), true);
});

test("a name the route cannot accept is not sent", () => {
  const entry = parseEntry({ horseName: "A".repeat(81), track: "Park", raceNumber: 1, raceDate: "2026-12-20" });
  assert.ok(entry);
  const request = claimExplain(entry);
  assert.equal(request.endpoint, "");
  assert.deepEqual(request.body, {});
  assert.equal(request.limit.includes("Nothing was generated"), true);
});

test("a prose race number is not forced into a race briefing", () => {
  const entry = parseEntry({ horseName: "Soft Number", track: "Park", raceNumber: "Race 9", raceDate: "Dec 20, 2026" });
  assert.ok(entry);
  const request = claimExplain(entry);
  assert.equal(request.endpoint, "/api/ai/sale-hip-analyze");
  assert.equal(String(request.body.notes).includes("Race 9"), true);
  assert.equal(String(request.body.notes).includes("Dec 20, 2026"), true);
});
