import assert from "node:assert/strict";
import test from "node:test";
import { parseOverview, parseStay } from "../src/reproduction/foalingBillingRules.ts";
import {
  carryingLabel,
  dueFromRecipDate,
  emptyRecipCross,
  pregnancyDonorName,
  recipCrossError,
  recipCrossPayload,
  recipHorseFields,
  recipPatchPayload,
  showPregnancyDonor,
} from "../src/reproduction/foalingRecipRules.ts";

test("overview hides recip check-in unless the backend says it is ready", () => {
  assert.equal(parseOverview({}).canCheckInRecip, false);
  assert.equal(parseOverview({ canCheckInRecip: true }).canCheckInRecip, true);
});

test("stays rely on isRecip even when carrying is filled for an ordinary mare", () => {
  const ordinary = parseStay({
    id: "stay-1",
    memberHorseId: "horse-1",
    arrivedOn: "2026-12-20",
    isRecip: false,
    carryingLabel: "Carrying: Dash x Silver",
    carrying: {
      pregnancyId: "preg-1",
      sireName: "Dash",
      donorMareName: "Silver",
      expectedFoalingDate: "2027-11-01",
    },
  });
  assert.equal(ordinary?.isRecip, false);
  assert.equal(ordinary?.carryingLabel, null);
  assert.equal(ordinary?.carrying?.sireName, "Dash");

  const recip = parseStay({
    id: "stay-2",
    memberHorseId: "horse-2",
    arrivedOn: "2026-12-20",
    isRecip: true,
    carrying: {
      pregnancyId: "preg-2",
      sireName: "Dash Ta Fame",
      donorMareName: "Typed Donor",
      expectedFoalingDate: "2027-11-04",
    },
  });
  assert.equal(recip?.isRecip, true);
  assert.equal(recip?.carryingLabel, "Carrying: Dash Ta Fame x Typed Donor");
  assert.equal(recip?.carrying?.donorMareName, "Typed Donor");
});

test("recip payloads send one known date and keep a typed donor name", () => {
  const draft = {
    ...emptyRecipCross(),
    sireName: "Dash Ta Fame",
    donorMareName: "Outside Donor",
    dateKind: "transfer" as const,
    dateValue: "2026-03-10",
    providerName: "Valley ET",
  };
  assert.equal(recipCrossError(draft), "");
  assert.deepEqual(recipCrossPayload(draft), {
    sireName: "Dash Ta Fame",
    donorMareName: "Outside Donor",
    donorHorseId: null,
    stallionId: null,
    transferDate: "2026-03-10",
    providerName: "Valley ET",
  });
  assert.equal(dueFromRecipDate("transfer", "2026-03-10"), "2027-02-06");
  assert.equal(dueFromRecipDate("bred", "2026-03-03"), "2027-02-06");
  assert.deepEqual(recipHorseFields("573"), { tagNumber: "573", horseName: "573" });
  assert.deepEqual(recipHorseFields("Recip Star"), { horseName: "Recip Star" });
});

test("editing a recip sends only the dates the trainer changed", () => {
  const original = {
    pregnancyId: "preg-2",
    sireName: "Dash Ta Fame",
    stallionId: null,
    donorMareName: "Typed Donor",
    donorHorseId: null,
    conceptionDate: "2026-03-03",
    transferDate: "2026-03-10",
    expectedFoalingDate: "2027-02-06",
  };
  const sameDates = recipPatchPayload(
    {
      ...emptyRecipCross(original),
      sireName: "New Sire",
      dateKind: "due",
      dateValue: "2027-02-06",
    },
    original,
  );
  assert.equal(sameDates.sireName, "New Sire");
  assert.equal("expectedFoalingDate" in sameDates, false);
  assert.equal("conceptionDate" in sameDates, false);
  assert.equal("transferDate" in sameDates, false);

  const changedDue = recipPatchPayload(
    {
      ...emptyRecipCross(original),
      dateKind: "due",
      dateValue: "2027-02-10",
    },
    original,
  );
  assert.equal(changedDue.expectedFoalingDate, "2027-02-10");
  assert.equal("conceptionDate" in changedDue, false);
});

test("typed donor mare names show even without a barn horse id", () => {
  assert.equal(carryingLabel("Dash", "Typed Donor"), "Carrying: Dash x Typed Donor");
  assert.equal(pregnancyDonorName({ donorMareName: "Typed Donor", donorHorseId: null }), "Typed Donor");
  assert.equal(
    showPregnancyDonor({ donorMareName: "Typed Donor", donorHorseId: null, carryingHorseId: "recip-1" }),
    "Typed Donor",
  );
  assert.equal(
    showPregnancyDonor({ donorMareName: "", donorHorseId: "mare-1", carryingHorseId: "mare-1" }, new Map([["mare-1", "Silver Mare"]])),
    "",
  );
});
