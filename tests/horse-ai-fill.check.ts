import assert from "node:assert/strict";
import { test } from "node:test";
import type { HorseInput } from "../src/components/community/api.ts";
import {
  LIVE_LOOKUP_PUBLIC_NOTICE,
  LIVE_LOOKUP_STAYBLZ_NOTICE,
  aiFillMissingLabels,
  aiFillReady,
  applyHorseAiFillWrites,
  closeHorseAiFillSpelling,
  liveLookupFallbackNotice,
  liveLookupUnavailableEmpty,
  parseHorseAiFill,
  planHorseAiFillWrites,
  remainingBlankLabels,
  sireSpellingNote,
  undoHorseAiFillWrites,
} from "../src/horses/horseAiFillRules.ts";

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

test("registered AI Fill needs only the registered name; unregistered needs sire and dam", () => {
  assert.equal(aiFillReady({ name: "Perfect Practice", sire: "One Famous Eagle", dam: "" }, false), true);
  assert.equal(aiFillReady({ name: "Perfect Practice", sire: "", dam: "" }, false), true);
  assert.equal(aiFillReady({ name: "", sire: "One Famous Eagle", dam: "" }, false), false);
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
  assert.equal(answer.transient, false);
});

test("a transient unmatched answer is retryable, not a true miss", () => {
  const flagged = parseHorseAiFill({ matched: false, transient: true, profile: {}, note: null });
  assert.equal(flagged.matched, false);
  assert.equal(flagged.transient, true);
  const live = parseHorseAiFill({ matched: false, profile: {}, note: "AI Fill could not finish. Try again." });
  assert.equal(live.matched, false);
  assert.equal(live.transient, true);
});

test("live lookup fallback fields are optional and drive the stored-records notice", () => {
  const oldMatch = parseHorseAiFill({
    matched: true,
    profile: { sire: "Hennessy", registrationNumber: "4847210" },
  });
  assert.equal(oldMatch.liveLookupUnavailable, false);
  assert.equal(oldMatch.source, null);
  assert.equal(liveLookupFallbackNotice(oldMatch), null);
  assert.equal(liveLookupUnavailableEmpty(oldMatch), false);

  const stored = parseHorseAiFill({
    matched: true,
    liveLookupUnavailable: true,
    source: "stayblz_records",
    code: "matched",
    profile: { sire: "Hennessy", registrationNumber: "4847210", foaledYear: 2004 },
  });
  assert.equal(stored.matched, true);
  assert.equal(liveLookupFallbackNotice(stored), LIVE_LOOKUP_STAYBLZ_NOTICE);

  const published = parseHorseAiFill({
    matched: true,
    liveLookupUnavailable: true,
    source: "public_records",
    code: "matched",
    profile: { sire: "Hennessy" },
  });
  assert.equal(liveLookupFallbackNotice(published), LIVE_LOOKUP_PUBLIC_NOTICE);

  const unavailable = parseHorseAiFill({
    matched: false,
    liveLookupUnavailable: true,
    source: "none",
    code: "live_lookup_unavailable",
    profile: {},
    note: "Live lookup is unavailable. Try again.",
  });
  assert.equal(unavailable.matched, false);
  assert.equal(unavailable.transient, true);
  assert.equal(liveLookupUnavailableEmpty(unavailable), true);
  assert.equal(liveLookupFallbackNotice(unavailable), null);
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

test("AI Fill keeps a multi-sentence About past 255 characters", () => {
  const about = [
    "Perfect Practice is a 2018 Quarter Horse mare by One Famous Eagle.",
    "She won at Los Alamitos and later produced runners with the same early speed.",
    "Owners describe her as calm in the stall and sharp when asked.",
  ].join("\n\n");
  const longAbout = `${about} ${"She stays sound and willing in training. ".repeat(30)}`.trim();
  assert.ok(longAbout.length > 1200);
  const answer = parseHorseAiFill({
    matched: true,
    profile: { ...matched.profile, description: longAbout },
  });
  assert.equal(answer.profile.description, longAbout);
  assert.ok((answer.profile.description || "").length > 255);
  assert.equal((answer.profile.description || "").includes("\n\n"), true);
  const writes = planHorseAiFillWrites(blank, answer.profile, {}, "racing");
  const aboutWrite = writes.find((write) => write.field === "description");
  assert.equal(aboutWrite?.value, longAbout);
});

test("a close sire spelling updates to the canonical published sire", () => {
  assert.equal(closeHorseAiFillSpelling("Hennesey", "Hennessy"), true);
  assert.equal(closeHorseAiFillSpelling("hennessy", "Hennessy"), true);
  assert.equal(closeHorseAiFillSpelling("Tapit", "Hennessy"), false);
  const typed = { ...blank, name: "Bundle Doe", sire: "Hennesey" };
  const answer = parseHorseAiFill({
    matched: true,
    profile: {
      name: "Bundle Doe",
      breed: "Quarter Horse",
      sex: "mare",
      foaledYear: 2014,
      color: "Bay",
      sire: "Hennessy",
      dam: "Bundle Of Roses",
      damSire: "Dash Ta Fame",
      registrationNumber: "4847210",
      description: "Bundle Doe is an AQHA mare.",
    },
  });
  assert.equal(answer.matched, true);
  assert.equal(answer.profile.sire, "Hennessy");
  assert.equal(answer.profile.registrationNumber, "4847210");
  const writes = planHorseAiFillWrites(typed, answer.profile, {}, "racing");
  const sireWrite = writes.find((write) => write.field === "sire");
  const registrationWrite = writes.find((write) => write.field === "registrationNumber");
  assert.equal(sireWrite?.value, "Hennessy");
  assert.equal(sireWrite?.previous, "Hennesey");
  assert.equal(registrationWrite?.value, "4847210");
  assert.equal(sireSpellingNote("Hennesey", "Hennessy"), 'Updated sire spelling to "Hennessy"');
  const next = applyHorseAiFillWrites(typed, writes);
  assert.equal(next.sire, "Hennessy");
  assert.equal(next.registrationNumber, "4847210");
  const kept = planHorseAiFillWrites({ ...typed, sire: "Tapit" }, answer.profile, {}, "racing");
  assert.equal(kept.some((write) => write.field === "sire"), false);
});

test("AI Fill reads a root or facts registration number", () => {
  const rooted = parseHorseAiFill({
    matched: true,
    registration_number: 4847210,
    profile: { name: "Bundle Doe", breed: "Quarter Horse", sire: "Hennessy" },
  });
  assert.equal(rooted.profile.registrationNumber, "4847210");
  const facts = parseHorseAiFill({
    matched: true,
    profile: { name: "Bundle Doe", breed: "Quarter Horse" },
    facts: [{ label: "Registration Number", value: "4847210" }],
  });
  assert.equal(facts.profile.registrationNumber, "4847210");
});

test("missing labels name the fields AI Fill still needs", () => {
  assert.deepEqual(aiFillMissingLabels({ name: "", sire: "", dam: "" }, false), ["Horse name"]);
  assert.deepEqual(aiFillMissingLabels({ name: "Perfect Practice", sire: "", dam: "" }, false), []);
  assert.deepEqual(aiFillMissingLabels({ name: "", sire: "One Famous Eagle", dam: "" }, true), ["Dam"]);
});

test("Registration Number stays unverified only when the response left it blank", () => {
  const filled = { ...blank, registrationNumber: "4847210" };
  assert.equal(remainingBlankLabels(filled, ["registrationNumber"]).includes("Registration Number"), false);
  assert.equal(remainingBlankLabels(blank, ["registrationNumber"]).includes("Registration Number"), true);
});
