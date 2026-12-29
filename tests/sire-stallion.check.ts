import assert from "node:assert/strict";
import { test } from "node:test";
import {
  pickExactStallions,
  sireEarningsLabel,
  sireFacts,
  sireFeeLabel,
  sireNameKey,
  sireRecordLabel,
} from "../src/components/horses/sireStallion.ts";

const yaupon = {
  id: "06d59064-69ba-45ca-b5a3-ed0e6749cbc8",
  name: "Yaupon",
  breed: "thoroughbred",
  sire: "Uncle Mo",
  dam: "Modification",
  damSire: "Vindication",
  fee: 10_000_000,
  feeCurrency: "USD",
  feeTerms: "live_foal",
  availability: "open",
  raceRecord: { starts: 8, wins: 6, places: 0, shows: 0, earnings: 70_326_400, currency: "USD" },
  status: "published" as const,
};

test("sire names match after a country suffix and extra spaces", () => {
  assert.equal(sireNameKey("Demarchelier (GB)"), "demarchelier");
  assert.equal(sireNameKey("  Yaupon  "), "yaupon");
});

test("directory hits keep only the published stallion with that name", () => {
  const matches = pickExactStallions(
    [
      { ...yaupon, name: "Local Knowledge", sire: "Yaupon" },
      yaupon,
      { ...yaupon, id: "draft", status: "draft" },
    ],
    "Yaupon (USA)",
    "Thoroughbred",
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0]?.id, yaupon.id);
});

test("listed sire facts use stored record, earnings, and fee", () => {
  assert.equal(sireRecordLabel(yaupon.raceRecord), "8 starts · 6-0-0");
  assert.equal(sireEarningsLabel(yaupon.raceRecord), "$703,264");
  assert.equal(sireFeeLabel(yaupon), "$100,000");
  const facts = Object.fromEntries(sireFacts(yaupon).map((row) => [row.label, row.value]));
  assert.equal(facts.Sire, "Uncle Mo");
  assert.equal(facts.Dam, "Modification");
  assert.equal(facts["Dam sire"], "Vindication");
  assert.equal(facts["Race record"], "8 starts · 6-0-0");
  assert.equal(facts["Lifetime earnings"], "$703,264");
  assert.equal(facts["Stud fee"], "$100,000");
  assert.equal(facts.Standing, "Taking bookings");
});

test("missing record, private fee, and closed standing stay labelled", () => {
  const sparse = {
    ...yaupon,
    sire: "",
    dam: "Known Dam",
    damSire: "",
    fee: null,
    availability: "closed",
    raceRecord: {},
  };
  const facts = Object.fromEntries(sireFacts(sparse).map((row) => [row.label, row.value]));
  assert.equal(facts.Sire, undefined);
  assert.equal(facts.Dam, "Known Dam");
  assert.equal(facts["Dam sire"], undefined);
  assert.equal(facts["Race record"], "Not on file");
  assert.equal(facts["Lifetime earnings"], "Not on file");
  assert.equal(facts["Stud fee"], "Private fee");
  assert.equal(facts.Standing, "Not standing this season");
});
