import assert from "node:assert/strict";
import test from "node:test";
import {
  billThroughToast,
  chargeStatusLabel,
  checkInMaresFrom,
  dollarsToCents,
  parseOverview,
  sortCheckInMares,
  unbilledBoardTotal,
  unbilledPillLabel,
  foalingMoney,
} from "../src/reproduction/foalingBillingRules.ts";

const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;

test("foaling overview parses stays, charges, and presets", () => {
  const overview = parseOverview({
    stays: [{
      id: "stay-1",
      memberHorseId: "horse-1",
      locationName: "Wyoming Ranch",
      arrivedOn: "2026-12-20",
      dayRateCents: 3500,
      unbilledDays: 7,
      unbilledBoardCents: 24500,
      horseName: "Silver Mare",
      collarNumber: "12",
      clientName: "Riley Client",
      active: true,
    }],
    charges: [{
      id: "chg-1",
      horseId: "horse-1",
      horseName: "Silver Mare",
      category: "board",
      description: "Foaling board",
      quantity: 7,
      unitCents: 3500,
      amountCents: 24500,
      serviceOn: "2026-12-26",
      status: "unbilled",
    }],
    presets: [{ id: "foaling_fee", label: "Foaling Fee", category: "breeding", unitCents: 50000, description: "Foaling Fee" }],
  });
  assert.equal(overview.stays[0]?.horseName, "Silver Mare");
  assert.equal(overview.stays[0]?.unbilledDays, 7);
  assert.equal(overview.charges[0]?.amountCents, 24500);
  assert.equal(overview.presets[0]?.label, "Foaling Fee");
});

test("empty overview still offers the default foaling service tiles", () => {
  const overview = parseOverview({});
  assert.equal(overview.stays.length, 0);
  assert.equal(overview.presets.some((preset) => preset.id === "custom_service"), true);
});

test("unbilled pills and bill-through toasts stay in plain English", () => {
  assert.equal(unbilledPillLabel({ unbilledDays: 0, unbilledBoardCents: 0 }, money), "Up to date");
  assert.equal(unbilledPillLabel({ unbilledDays: 7, unbilledBoardCents: 24500 }, money), "7 unbilled days ($245)");
  assert.equal(billThroughToast(7, 24500, money), "Added 7 days ($245) to Barn Office billing");
  assert.equal(chargeStatusLabel("unbilled"), "Unbilled");
  assert.equal(chargeStatusLabel("invoiced"), "Invoiced");
});

test("foaling money drops cents on whole-dollar rates", () => {
  assert.equal(foalingMoney(3500), "$35");
  assert.equal(foalingMoney(24500), "$245");
  assert.equal(foalingMoney(4550), "$45.50");
});

test("dollar inputs convert to cents and reject blanks", () => {
  assert.equal(dollarsToCents("35"), 3500);
  assert.equal(dollarsToCents("$45.50"), 4550);
  assert.equal(dollarsToCents(""), null);
  assert.equal(dollarsToCents("-1"), null);
});

test("check-in list puts client mares first and skips mares already on board", () => {
  const mares = checkInMaresFrom({
    barn: [
      { id: "h1", horseName: "Barn Mare", sex: "Mare", ownership: "stable", saddlecloth: 4 },
      { id: "h2", horseName: "Silver Mare", sex: "Mare", ownership: "client", clientName: "Riley Client", billingClientId: "c1", saddlecloth: 12 },
      { id: "h3", horseName: "Stay Mare", sex: "Mare", ownership: "client", saddlecloth: 8 },
    ],
    mares: [{
      id: "m2",
      memberHorseId: "h2",
      horseName: "Silver Mare",
      ownership: "client",
      clientName: "Riley Client",
      billingClientId: "c1",
    }],
    stays: [{
      id: "stay-3",
      stableId: "s1",
      memberHorseId: "h3",
      reproMareId: null,
      locationName: "Wyoming Ranch",
      billingClientId: null,
      arrivedOn: "2026-12-20",
      departedOn: null,
      dayRateCents: 3500,
      billedThrough: null,
      notes: "",
      active: true,
      unbilledDays: 1,
      unbilledBoardCents: 3500,
      unbilledFrom: "2026-12-20",
      unbilledThrough: "2026-12-20",
      horseName: "Stay Mare",
      collarNumber: "8",
      photoUrl: null,
      clientName: "",
    }],
    isMare: (sex) => sex.toLowerCase() === "mare",
    photoFor: () => null,
  });
  assert.deepEqual(mares.map((mare) => mare.horseName), ["Silver Mare", "Barn Mare"]);
  assert.equal(mares[0]?.reproMareId, "m2");
  assert.equal(mares[0]?.collarNumber, "12");
  assert.equal(unbilledBoardTotal([{
    id: "stay-3",
    stableId: "s1",
    memberHorseId: "h3",
    reproMareId: null,
    locationName: "Wyoming Ranch",
    billingClientId: null,
    arrivedOn: "2026-12-20",
    departedOn: null,
    dayRateCents: 3500,
    billedThrough: null,
    notes: "",
    active: true,
    unbilledDays: 7,
    unbilledBoardCents: 24500,
    unbilledFrom: "2026-12-20",
    unbilledThrough: "2026-12-26",
    horseName: "Stay Mare",
    collarNumber: "8",
    photoUrl: null,
    clientName: "",
  }]), 24500);
  assert.equal(sortCheckInMares(mares)[0]?.ownership, "client");
});
