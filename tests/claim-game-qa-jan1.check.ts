import assert from "node:assert/strict";
import { test } from "node:test";
import { commercialValueView, isWatchOutFragment, watchOutsFor } from "../src/claim-game/cardDisplay.ts";
import { parseEntry } from "../src/claim-game/parse.ts";
import { formatSaleHistoryText } from "../src/claim-game/saleHistory.ts";
import { claimGameGradeView, blackTypeDetail } from "../src/lib/claimGameGrades.ts";
import { readOptionalClaim } from "../src/claim-game/raceEntryRules.ts";

test("catalog sale dicts format as readable text", () => {
  const raw = "SARAUG'24 $230K · {'sale': 'New York Bred Yearlings', 'hip': '373', 'date': '2024-08-11', 'price': 'not shown', 'source': 'https://www.fasigtipton.com/catalogs/2024/0811/373.pdf'}";
  const formatted = formatSaleHistoryText(raw);
  assert.match(formatted, /SARAUG'24 \$230K/);
  assert.match(formatted, /New York Bred Yearlings/);
  assert.match(formatted, /Hip 373/);
  assert.doesNotMatch(formatted, /\{'sale'/);
  assert.equal(
    formatSaleHistoryText({ sale: "Keeneland k424", hip: "211", date: "January 2024", price: "not shown" }),
    "Keeneland k424 · Hip 211 · January 2024 · price not shown",
  );
});

test("finished no-comps cards never say Comps pending", () => {
  const finished = parseEntry({
    id: "bourbon-tiger",
    horseName: "Bourbon Tiger",
    claimingPrice: 6250,
    commercialValueEstimate: null,
    compCount: 0,
  });
  assert.equal(commercialValueView(finished!)?.label, "No sale comps on file");
  assert.equal(commercialValueView(finished!)?.pending, false);

  const stillPending = parseEntry({
    id: "pending-status",
    horseName: "Pending Horse",
    claimingPrice: 10000,
    commercialValueEstimate: null,
    commercialValueStatus: "pending",
  });
  assert.equal(commercialValueView(stillPending!)?.label, "Comps pending");
});

test("picks optionalClaim reads from the same URL key as Race Entries", () => {
  assert.equal(readOptionalClaim(new URLSearchParams("optionalClaim=straight")), "straight");
  assert.equal(readOptionalClaim(new URLSearchParams("optionalClaim=optional")), "optional");
  assert.equal(readOptionalClaim(new URLSearchParams("")), "all");
});

test("first-dam lines are labeled once and not duplicated", () => {
  const raging = parseEntry({
    horseName: "Raging Current",
    claimingPrice: 12500,
    ownBlackTypeText: "First dam (Acqua Fresh): At 3: 1st GP Seleccion(Uru-G1)",
    damBlackTypeText: "At 3: 1st GP Seleccion(Uru-G1)",
    damBlackType: true,
  });
  const detail = blackTypeDetail(raging!);
  assert.match(detail, /First dam/);
  assert.equal(detail.split("At 3: 1st GP Seleccion").length - 1, 1);

  const showOff = parseEntry({
    horseName: "Show Off",
    claimingPrice: 30000,
    ownBlackTypeText: "At 4: 3rd Ginger Punch Handicap (Black Type)",
    damBlackTypeText: "At 3: 3rd OBS Championship S",
    damBlackType: true,
  });
  assert.match(blackTypeDetail(showOff!), /First dam: At 3: 3rd OBS Championship S/);
  const grades = claimGameGradeView(showOff!);
  const family = grades?.categories.find((row) => row.id === "blackTypeFamily");
  assert.match(family?.detail ?? "", /First dam/);
});

test("watch-out fragments are dropped", () => {
  assert.equal(isWatchOutFragment("Mcl"), true);
  assert.equal(isWatchOutFragment("Market St"), true);
  assert.equal(isWatchOutFragment("Iracebeth ("), true);
  assert.equal(isWatchOutFragment("Vet's list not checked"), false);
  const entry = parseEntry({
    horseName: "Promise Me Amelody",
    claimingPrice: 16000,
    whatsNotGood: ["Vet's list not checked", "Mcl", "Market St", "Iracebeth ("],
  });
  assert.deepEqual(watchOutsFor(entry!, []), ["Vet's list not checked"]);
});
