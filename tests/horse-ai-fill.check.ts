import assert from "node:assert/strict";
import { test } from "node:test";
import type { HorseInput } from "../src/components/community/api.ts";
import {
  aiFillMissingLabels,
  aiFillReady,
  applyHorseAiFillWrites,
  parseHorseAiFill,
  planHorseAiFillWrites,
  undoHorseAiFillWrites,
} from "../src/horses/horseAiFill.ts";

const blank: HorseInput = {
  name: "Perfect Practice",
  breed: "",
  sex: "",
  foaledYear: null,
  color: "",
  sire: "One Famous Eagle",
  dam: "",
  damSire: "",
  status: "racing",
  trainer: "",
  location: "",
  stateBred: "",
  inFoalTo: "",
  coverDate: "",
  description: "",
  visibility: "inherit",
};

const matched = {
  matched: true,
  partial: false,
  profile: {
    name: "Perfect Practice",
    breed: "Quarter Horse",
    sex: "mare",
    foaledYear: 2018,
    color: "Sorrel",
    sire: "One Famous Eagle",
    dam: "Cashing In",
    damSire: "First Down Dash",
    status: null,
    trainer: null,
    location: null,
    stateBred: "TX",
    inFoalTo: null,
    coverDate: null,
    description: null,
  },
  filledFields: ["breed", "sex", "foaledYear", "color", "dam", "damSire", "stateBred"],
  missingFields: ["status", "trainer", "location"],
  sources: ["https://www.example.com/perfect-practice"],
  note: null,
};

test("registered AI Fill needs name and sire; unregistered needs sire and dam", () => {
  assert.equal(aiFillReady({ name: "Perfect Practice", sire: "One Famous Eagle", dam: "" }, false), true);
  assert.equal(aiFillReady({ name: "Perfect Practice", sire: "", dam: "" }, false), false);
  assert.equal(aiFillReady({ name: "", sire: "One Famous Eagle", dam: "Cashing In" }, true), true);
  assert.equal(aiFillReady({ name: "", sire: "One Famous Eagle", dam: "" }, true), false);
});

test("a matched profile fills blanks and leaves a typed colour alone", () => {
  const answer = parseHorseAiFill(matched);
  assert.equal(answer.matched, true);
  const typed = { ...blank, color: "Bay" };
  const writes = planHorseAiFillWrites(typed, answer.profile, {}, "racing");
  const fields = writes.map((write) => write.field);
  assert.deepEqual(fields, ["breed", "sex", "foaledYear", "dam", "damSire", "stateBred"]);
  const next = applyHorseAiFillWrites(typed, writes);
  assert.equal(next.breed, "Quarter Horse");
  assert.equal(next.sex, "mare");
  assert.equal(next.foaledYear, 2018);
  assert.equal(next.color, "Bay");
  assert.equal(next.dam, "Cashing In");
  assert.equal(next.damSire, "First Down Dash");
  assert.equal(next.stateBred, "TX");
  const undone = undoHorseAiFillWrites(next, writes);
  assert.equal(undone.breed, "");
  assert.equal(undone.color, "Bay");
  assert.equal(undone.dam, "");
});

test("an unmatched answer stays unmatched", () => {
  const answer = parseHorseAiFill({ matched: false, partial: false, profile: {}, filledFields: [], missingFields: [], sources: [], note: null });
  assert.equal(answer.matched, false);
});

test("a nested or root profile still maps verified fields", () => {
  const nested = parseHorseAiFill({
    matched: true,
    profile: { breed: "Quarter Horse", sex: "mare", foaledYear: 2018, colour: "Sorrel", dam: "Cashing In" },
  });
  assert.equal(nested.matched, true);
  assert.equal(nested.profile.breed, "Quarter Horse");
  assert.equal(nested.profile.color, "Sorrel");
  const rooted = parseHorseAiFill({
    breed: "Quarter Horse",
    sex: "mare",
    foaledYear: 2018,
    dam: "Cashing In",
  });
  assert.equal(rooted.matched, true);
  assert.equal(rooted.profile.dam, "Cashing In");
});

test("missing labels name the two fields AI Fill still needs", () => {
  assert.deepEqual(aiFillMissingLabels({ name: "", sire: "", dam: "" }, false), ["Horse name", "Sire"]);
  assert.deepEqual(aiFillMissingLabels({ name: "Perfect Practice", sire: "", dam: "" }, false), ["Sire"]);
  assert.deepEqual(aiFillMissingLabels({ name: "", sire: "One Famous Eagle", dam: "" }, true), ["Dam"]);
});
