import assert from "node:assert/strict";
import { test } from "node:test";
import { parseClaimValue } from "../src/claim-value/model.ts";

const contract = {
  saved: true,
  updatedAt: "2026-12-18T16:15:00Z",
  horseName: "Party in the Army",
  sire: "Army Mule",
  dam: "Party Like Grandma",
  damSire: "Desert Party",
  sex: "colt",
  age: 3,
  breedingFuture: "breeding",
  claimingPriceUsd: 55000,
  ownBlackType: { confirmed: true, text: "At 3: 3rd Mike Lee S" },
  firstDam: { name: "Party Like Grandma", blackTypeConfirmed: true, blackTypeText: "At 2: 1st Seeking the Ante S." },
  earningsUsd: 305231,
  earningsToTag: 5.5,
  record: "11 sts: 3-5-3",
  salePriceUsd: null,
  saleToTag: null,
  salesChecked: false,
  risks: { vetsListChecked: false, scratched: false, alsoEligible: false, layoffChecked: true, longLayoff: false, layoffDays: 29 },
  whyValue: "own black type; black-type first dam.",
};

test("a saved contract record shows pedigree, value, and risks without inventing a ratio", () => {
  const view = parseClaimValue(contract);
  assert.ok(view);
  assert.equal(view.pedigree, "Army Mule × Party Like Grandma (Desert Party)");
  assert.equal(view.sexLine, "COLT — breeding future");
  assert.equal(view.gelding, false);
  assert.equal(view.facts.find((fact) => fact.label === "Own black type")?.value, "At 3: 3rd Mike Lee S");
  assert.equal(view.facts.find((fact) => fact.label === "Earnings")?.value, "$305,231");
  assert.equal(view.facts.find((fact) => fact.label === "Earnings vs tag")?.value, "5.5× the tag");
  assert.equal(view.facts.find((fact) => fact.label === "Sales")?.value, "Not checked");
  assert.equal(view.facts.find((fact) => fact.label === "Sales")?.unchecked, true);
  assert.equal(view.risks[0]?.label, "Vet's list not checked");
  assert.equal(view.risks[3]?.label, "29 days since last start");
  assert.equal(view.whyValue, "own black type; black-type first dam.");
});

test("a gelding is pronounced and an unsaved record stays empty", () => {
  const gelding = parseClaimValue({ saved: true, horseName: "Judge Davis", sex: "gelding", isGelding: true });
  assert.equal(gelding?.gelding, true);
  assert.equal(gelding?.sexLine, "GELDING — NO BREEDING FUTURE");
  assert.equal(parseClaimValue({ saved: false }), null);
  assert.equal(parseClaimValue({ ok: true }), null);
});

test("Danny's cache shape is read and a missing check stays Not checked", () => {
  const view = parseClaimValue({
    saved: true,
    identity: { horse: "Party in the Army", age_2026: 3 },
    pedigree: { sire: "Army Mule", dam: "Party Like Grandma", dam_sire: "Desert Party" },
    sex: { value: "colt", breeding_future_category: "breeding_future", is_gelding: false },
    value_evidence: {
      own_black_type: { confirmed: true, text: "At 3: 3rd Mike Lee S" },
      first_dam: { dam_name: "Party Like Grandma", dam_black_type_confirmed: true, dam_black_type_text: "At 2: 1st Seeking the Ante S." },
      record_and_earnings: { record: "11 sts: 3-5-3", earnings_usd: 305231 },
      sales_history: { sales_pq: null, max_sale_price_usd: null, last_checked_mt: "2026-12-18 09:15 AM MT" },
    },
    risk_flags: {
      vets_list: { checked: false, on_list: null },
      layoff: { checked: true, days_since_last_start: 147, is_long_layoff: true },
      scratches_and_entry_status: { scratched_on_entries: false, also_eligible: true },
    },
  });
  assert.ok(view);
  assert.equal(view.facts.find((fact) => fact.label === "Earnings vs tag")?.value, "Not checked");
  assert.equal(view.facts.find((fact) => fact.label === "Sales")?.value, "None listed");
  assert.equal(view.facts.find((fact) => fact.label === "First-dam black type")?.value.includes("Seeking the Ante"), true);
  assert.equal(view.risks.find((risk) => risk.label.startsWith("Long layoff"))?.label, "Long layoff · 147d");
  assert.equal(view.risks.find((risk) => risk.label === "Also eligible")?.tone, "caution");
});
