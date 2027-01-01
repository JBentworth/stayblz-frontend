import assert from "node:assert/strict";
import test from "node:test";
import { emailSendingConfigured } from "../src/alerts/emailSending.ts";
import { collectedInclFeeLabel, paymentChargedCents, paymentNetCents, sumCardFees, sumNetPaid } from "../src/components/billing/stable/collectedTotals.ts";
import { hasMarginValue, hasStartingPrice, resultColumnFlags } from "../src/components/stayblz-data/resultColumns.ts";
import { datedRaceText, raceDateOrTba } from "../src/nominations/raceDates.ts";
import { racingAge } from "../src/nominations/racingAge.ts";
import { foalingYearFromRacingAge, racingAgeFromFoaled, racingAgeYears } from "../src/share/racingAge.ts";

test("email sending stays unconfigured unless the API says otherwise", () => {
  assert.equal(emailSendingConfigured(null, { email_enabled: true }), false);
  assert.equal(emailSendingConfigured({ emailConfigured: true }), true);
});

test("result columns hide when every margin and SP is missing", () => {
  assert.equal(hasMarginValue(""), false);
  assert.equal(hasMarginValue("—"), false);
  assert.equal(hasMarginValue("1 1/2"), true);
  assert.equal(hasStartingPrice(null), false);
  assert.equal(hasStartingPrice(4.2), true);
  assert.deepEqual(resultColumnFlags([{ margin: null, startingPrice: null }, { margin: "—", startingPrice: null }]), {
    margin: false,
    startingPrice: false,
  });
});

test("Wyoming card dates keep one weekday and clean TBA punctuation", () => {
  assert.equal(datedRaceText("Friday, September 10, 2027"), "Friday, September 10, 2027");
  assert.equal(datedRaceText("Friday, Friday, September 10, 2027"), "Friday, September 10, 2027");
  assert.equal(raceDateOrTba("Finals; TBA"), "Dates TBA");
  assert.equal(raceDateOrTba("TBA"), "Dates TBA");
  assert.equal(raceDateOrTba("Trials: TBA"), "Trials: TBA");
});

test("collected totals use the barn payout, not the invoice amount", () => {
  const payment = { amount: 1030, invoiceAmount: 1000, cardFee: 30, fee: 70, net: 960, refunded: 0, status: "succeeded" as const, createdAt: "2027-01-01T12:00:00Z" };
  assert.equal(paymentNetCents(payment), 960);
  assert.equal(paymentChargedCents(payment), 1030);
  const inSpan = (day: string, from: string | null, to: string) => (!from || day >= from) && day <= to;
  const dayOf = (value: string | null | undefined) => (value ?? "").slice(0, 10);
  assert.equal(sumNetPaid([payment], "2027-01-01", "2027-01-01", dayOf, inSpan), 960);
  assert.equal(sumCardFees([payment], "2027-01-01", "2027-01-01", dayOf, inSpan), 30);
  assert.equal(collectedInclFeeLabel(30, (cents) => `$${(cents / 100).toFixed(2)}`), "Collected (incl. $0.30 card fee)");
});

test("racing age uses one January 1 helper", () => {
  assert.equal(racingAgeFromFoaled(2024, 2027), 3);
  assert.equal(racingAgeYears(2024, 2027), 3);
  assert.equal(racingAge(2024, 2027), 3);
  assert.equal(foalingYearFromRacingAge(3, 2027), 2024);
});
