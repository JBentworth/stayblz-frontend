import assert from "node:assert/strict";
import { test } from "node:test";
import { parseResult } from "../src/ai/contract.ts";
import { claimExplain } from "../src/claim-game/claimAi.ts";
import { boardPedigree, parseEntry } from "../src/claim-game/parse.ts";

const party = {
  id: "party",
  valueEntryId: "11111111-1111-4111-8111-111111111111",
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

test("claiming value posts the horse identity and not the card facts", () => {
  const entry = parseEntry(party);
  assert.ok(entry);
  const request = claimExplain(entry);
  assert.equal(request.endpoint, "/api/ai/claim-value");
  assert.equal(request.body.entryId, "11111111-1111-4111-8111-111111111111");
  assert.equal(request.body.horseId, "ff_party");
  assert.equal(request.body.horseName, "Party in the Army");
  assert.equal(request.body.raceDate, "2026-12-20");
  assert.equal(request.body.trackName, "Belmont Park");
  assert.equal(request.body.claimEntryId, undefined);
  assert.equal(request.body.mode, undefined);
  const packed = JSON.stringify(request.body);
  assert.equal(packed.includes("305231"), false);
  assert.equal(packed.includes("secret barn note"), false);
  assert.equal(packed.includes("own black type"), false);
});

test("a card without a uuid still names the horse", () => {
  const entry = parseEntry({ horseName: "Only a Name", sire: "Some Sire", claimingPrice: 8000, id: "partial" });
  assert.ok(entry);
  const request = claimExplain(entry);
  assert.equal(request.endpoint, "/api/ai/claim-value");
  assert.equal(request.body.entryId, undefined);
  assert.equal(request.body.horseName, "Only a Name");
  assert.equal(JSON.stringify(request.body).includes("8000"), false);
});

test("a claiming-value draft keeps value versus the tag and the risks", () => {
  const result = parseResult({
    draft: true,
    requiresReview: true,
    nameLine: "Value Filly (Army Mule × Party Like Grandma (Desert Party))",
    pedigree: "Army Mule × Party Like Grandma (Desert Party)",
    breedingFutureLabel: "Breeding-future prospect",
    headline: "Draft for review",
    explanation: "Own black type against the stored tag.",
    valueVersusTag: ["Career earnings $246,446 (4.9x the $55,000 tag)"],
    risks: ["Vet's list: Not checked"],
    notChecked: ["Vet's list: Not checked"],
    usage: { feature: "claiming_value" },
  });
  assert.ok(result);
  assert.equal(result.title, "Value Filly (Army Mule × Party Like Grandma (Desert Party))");
  assert.equal(result.summary, "Own black type against the stored tag.");
  assert.equal(result.sections.find((section) => section.label === "Value versus tag")?.body, "Career earnings $246,446 (4.9x the $55,000 tag)");
  assert.equal(result.sections.find((section) => section.label === "Risks")?.body, "Vet's list: Not checked");
  assert.deepEqual(result.warnings, ["Vet's list: Not checked"]);
  assert.equal(result.usage, null);
});
