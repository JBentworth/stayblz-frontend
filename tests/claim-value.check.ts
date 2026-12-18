import assert from "node:assert/strict";
import { test } from "node:test";
import { parseClaimValue } from "../src/claim-value/model.ts";

const stored = {
  stored: true,
  unavailable: false,
  horseName: "Value Filly",
  nameLine: "Value Filly (Army Mule × Party Like Grandma (Desert Party))",
  pedigree: "Army Mule × Party Like Grandma (Desert Party)",
  sire: "Army Mule",
  dam: "Party Like Grandma",
  damSire: "Desert Party",
  sex: "filly",
  sexLine: "Sex: FILLY — breeding-future prospect.",
  breedingFutureCategory: "breeding_future",
  breedingFutureLabel: "Breeding-future prospect",
  gelding: false,
  age: 3,
  followPath: "/h/example?promptFollow=1",
  updatedAt: "2026-12-18T16:15:00.000Z",
  reportGenerated: "2026-12-18 09:15 AM MT",
  notChecked: ["Vet's list: Not checked"],
  entries: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      raceDate: "2026-12-20",
      trackName: "Delta Downs",
      raceNumber: 2,
      claimingPrice: 55000,
      tier: "$50k+",
      ownBlackType: { confirmed: true, text: "At 3: 3rd Mike Lee S", status: "At 3: 3rd Mike Lee S" },
      firstDamBlackType: { confirmed: true, text: "At 2: 1st Seeking the Ante S.", damName: "Party Like Grandma", status: "At 2: 1st Seeking the Ante S." },
      record: "11 sts: 3-5-3",
      earningsUsd: 246446,
      earningsToTag: 4.9,
      earningsComparedWithTag: "Career earnings $246,446 (4.9x the $55,000 tag)",
      salesHistory: { salesPq: null, catalogSales: null, maxSalePriceUsd: null },
      saleToTag: null,
      saleComparedWithTag: null,
      whyValue: "own black type",
      riskFlags: [],
      scratched: false,
      alsoEligible: false,
      longLayoff: "Not checked",
      layoffDays: null,
      vetsList: { checked: false, onList: null, status: "Not checked" },
      notChecked: ["Vet's list: Not checked"],
    },
  ],
};

test("a stored profile uses the server's sentences and does not divide the tag", () => {
  const parsed = parseClaimValue(stored);
  assert.equal(parsed?.kind, "ready");
  if (parsed?.kind !== "ready") return;
  assert.equal(parsed.value.pedigree, "Army Mule × Party Like Grandma (Desert Party)");
  assert.equal(parsed.value.breedingFutureLabel, "Breeding-future prospect");
  assert.equal(parsed.value.gelding, false);
  assert.equal(parsed.value.age, "3yo");
  const entry = parsed.value.entries[0];
  assert.equal(entry?.facts.find((fact) => fact.label === "Earnings vs tag")?.value, "Career earnings $246,446 (4.9x the $55,000 tag)");
  assert.equal(entry?.facts.find((fact) => fact.label === "Sale vs tag")?.value, "Not checked");
  assert.equal(entry?.facts.find((fact) => fact.label === "Sales")?.unchecked, true);
  assert.equal(entry?.risks.find((risk) => risk.label === "Long layoff: Not checked")?.tone, "muted");
  assert.equal(entry?.risks.find((risk) => risk.label === "Vet's list: Not checked")?.tone, "muted");
  assert.equal(JSON.stringify(parsed.value).includes("4.481"), false);
});

test("a gelding label is the server's line, and an empty or missing table stays empty", () => {
  const gelding = parseClaimValue({
    stored: true,
    unavailable: false,
    horseName: "Judge Davis",
    breedingFutureLabel: "GELDING — NO BREEDING FUTURE",
    gelding: true,
    entries: [{ id: "g", longLayoff: true, layoffDays: 120, vetsList: { status: "On the list", onList: true } }],
  });
  assert.equal(gelding?.kind, "ready");
  if (gelding?.kind === "ready") {
    assert.equal(gelding.value.gelding, true);
    assert.equal(gelding.value.breedingFutureLabel, "GELDING — NO BREEDING FUTURE");
    assert.equal(gelding.value.entries[0]?.risks[0]?.label, "Long layoff · 120d");
  }
  const empty = parseClaimValue({ stored: false, unavailable: false, horseName: "Value Filly", breedingFutureLabel: "Not checked", gelding: null, entries: [], notChecked: ["claiming value"] });
  assert.deepEqual(empty, { kind: "empty", horseName: "Value Filly", notChecked: ["claiming value"] });
  assert.deepEqual(parseClaimValue({ stored: false, unavailable: true }), { kind: "unavailable" });
  assert.equal(parseClaimValue({ saved: true, horseName: "Old shape" }), null);
});
