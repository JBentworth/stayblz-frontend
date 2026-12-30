import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError } from "../src/api.ts";
import {
  breakdownFromBalance,
  breakdownFromPayment,
  breakdownLines,
  calendarDate,
  calendarDateText,
  onlinePayments,
  invoicePayoutStatusLabel,
  paymentStatusLabel,
  payoutErrorMessage,
  payoutFailedNotice,
  payoutStatusLabel,
  processorUnknown,
  shortBankName,
  timingNote,
} from "../src/components/billing/stable/payouts.ts";

const split = {
  invoiceAmount: 1000,
  cardFeePaid: 30,
  processingFee: 60,
  stayblzFee: 10,
  combinedFee: null,
  barnKeeps: 960,
  refunded: 0,
  disputed: 0,
  remaining: 960,
  splitKnown: true,
};

test("YYYY-MM-DD stays that calendar date", () => {
  assert.equal(calendarDate("2027-01-02"), "2027-01-02");
  assert.equal(calendarDate("2027-01-02T00:00:00.000Z"), null);
  assert.equal(calendarDate(null), null);
  assert.match(calendarDateText("2027-01-02"), /Jan 2, 2027/);
  assert.equal(calendarDateText(null), "");
});

test("a known split lists invoice, client card fee, one processing fee, and what the barn gets", () => {
  const lines = breakdownLines(split);
  assert.deepEqual(
    lines.map((line) => line.label),
    ["Invoice payments", "Card fee paid by client", "Processing fee", "You get"],
  );
  assert.equal(lines.find((line) => line.key === "processing")?.amount, -70);
  assert.equal(lines.at(-1)?.amount, 960);
  assert.equal(
    lines.some((line) => line.label === "Stayblz fee"),
    false,
  );
});

test("an expanded payout can hide invoice payments when the listed invoices already add up", () => {
  const lines = breakdownLines(split, { barnGets: 960, barnGetsLabel: "Deposit", hideInvoice: true });
  assert.deepEqual(
    lines.map((line) => line.label),
    ["Card fee paid by client", "Processing fee", "Deposit"],
  );
});

test("an unknown split uses one processing fee line and does not invent a Stayblz split", () => {
  const lines = breakdownLines({ ...split, splitKnown: false, processingFee: null, stayblzFee: null, combinedFee: 70 });
  assert.deepEqual(
    lines.map((line) => line.label),
    ["Invoice payments", "Card fee paid by client", "Processing fee", "You get"],
  );
  assert.equal(lines.find((line) => line.key === "processing")?.amount, -70);
});

test("refunds and disputes appear only when they are nonzero", () => {
  assert.equal(
    breakdownLines(split).some((line) => line.label === "Refunds" || line.label === "Disputes"),
    false,
  );
  const held = breakdownLines({ ...split, refunded: 100, disputed: 50, remaining: 810 });
  assert.ok(held.some((line) => line.label === "Refunds" && line.amount === -100));
  assert.ok(held.some((line) => line.label === "Disputes" && line.amount === -50));
  assert.equal(held.at(-1)?.amount, 810);
});

test("an older payment without a stored split keeps one combined fee", () => {
  const breakdown = breakdownFromPayment({ amount: 1030, fee: 70, net: 960, refunded: 0, cardFee: 30, invoiceAmount: 1000 });
  assert.equal(breakdown?.splitKnown, false);
  assert.equal(breakdown?.combinedFee, 70);
  assert.equal(breakdown?.processingFee, null);
  assert.equal(breakdown?.stayblzFee, null);
});

test("an older balance without breakdown uses one combined fee line", () => {
  const breakdown = breakdownFromBalance({ available: 960, pending: 0, gross: 1030, fees: 70, refunds: 0, paidOut: 0 });
  assert.equal(breakdown?.splitKnown, false);
  assert.equal(breakdown?.combinedFee, 70);
  assert.equal(breakdown?.barnKeeps, 960);
});

test("offline payments stay off the payouts list", () => {
  const rows = onlinePayments([
    { id: "1", invoiceId: "i", channel: "card", method: {}, amount: 1030, refunded: 0, status: "succeeded", createdAt: "2026-12-26T18:00:00Z" },
    { id: "2", invoiceId: "i", channel: "offline", method: {}, amount: 2500, refunded: 0, status: "succeeded", createdAt: "2026-12-26T18:00:00Z", payoutStatus: "offline" },
  ]);
  assert.deepEqual(
    rows.map((row) => row.id),
    ["1"],
  );
});

test("invoice payout status stays quiet and uses a calendar date", () => {
  assert.equal(invoicePayoutStatusLabel("pending", "2027-01-02"), "On its way, expected Jan 2");
  assert.equal(invoicePayoutStatusLabel("available", null), "Ready to pay out");
  assert.equal(invoicePayoutStatusLabel("paid_out", null), "Paid out");
  assert.equal(invoicePayoutStatusLabel("pending", "2027-01-02T08:00:00Z"), "On its way");
});

test("pending status shows the expected date only when availableOn is a calendar date", () => {
  assert.equal(paymentStatusLabel("pending", "2027-01-02"), "On its way · expected Jan 2, 2027");
  assert.equal(paymentStatusLabel("pending", null), "On its way");
  assert.equal(paymentStatusLabel("pending", "2027-01-02T08:00:00Z"), "On its way");
});

test("first payout waiting uses the one-time 7 day note", () => {
  assert.match(timingNote(true), /7 days/);
  assert.match(timingNote(true), /once/);
  assert.match(timingNote(false), /2 business days/);
  assert.match(timingNote(null), /2 business days/);
  assert.match(timingNote(undefined), /2 business days/);
});

test("processorBalanceKnown false is unknown, unless the API fell back to ledger figures", () => {
  assert.equal(processorUnknown({ available: 0, pending: 960, gross: 1030, fees: 70, refunds: 0, paidOut: 0, processorBalanceKnown: false }), true);
  assert.equal(processorUnknown({ available: 960, pending: 0, gross: 1030, fees: 70, refunds: 0, paidOut: 0 }), false);
  assert.equal(
    processorUnknown({ available: 960, pending: 0, gross: 1030, fees: 70, refunds: 0, paidOut: 0, processorBalanceKnown: false, processorBalanceFallback: true }),
    false,
  );
});

test("new payout error codes stay plain", () => {
  assert.match(payoutErrorMessage(new ApiError(503, "We couldn't check the barn's Stripe balance. Try again in a minute. Nothing was paid out.", "payout_balance_unavailable")), /couldn't check/);
  assert.match(payoutErrorMessage(new ApiError(409, "This money isn't available to pay out yet. Card payments stay pending until Stripe releases them.", "insufficient_balance")), /isn't available/);
  assert.match(payoutErrorMessage(new ApiError(409, "This request was already used for something else. Refresh and try again.", "idempotency_conflict")), /already used/);
  assert.equal(payoutFailedNotice({ status: "failed", failureMessage: "The account is closed." }), "This payout didn't go through: The account is closed. The money is back in your balance.");
  assert.equal(payoutFailedNotice({ status: "failed" }), "This payout didn't go through. The money is back in your balance.");
  assert.match(
    payoutStatusLabel({ status: "failed", arrivesOn: null, failureMessage: "There isn't enough available in the stable's Stripe balance yet." }),
    /This money isn't available to pay out yet/,
  );
  assert.doesNotMatch(
    payoutStatusLabel({ status: "failed", arrivesOn: null, failureMessage: "There isn't enough available in the stable's Stripe balance yet." }),
    /Stripe balance/,
  );
  assert.equal(shortBankName("JPMORGAN CHASE BANK, NA"), "Chase");
});
