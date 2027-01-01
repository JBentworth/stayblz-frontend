import assert from "node:assert/strict";
import test from "node:test";
import { alignedContextId } from "../src/nav/appContext";
import { last30NetCents, paymentChargedCents, paymentNetCents, sumCharged } from "../src/components/billing/stable/collectedTotals";
import { dayOf, inSpan } from "../src/components/billing/stable/financeMath";

const supreme = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "Supreme Q Racing", role: "owner" as const };
const canales = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", name: "Canales Racing Stayblz", role: "owner" as const };

const cardPayment = {
  amount: 1030,
  invoiceAmount: 1000,
  cardFee: 30,
  fee: 70,
  net: 960,
  refunded: 0,
  status: "succeeded" as const,
  createdAt: "2027-01-01T18:00:00Z",
};

test("SB-102: sidebar context follows the active barn unless Personal is chosen", () => {
  assert.equal(alignedContextId(canales.id, supreme.id, [supreme, canales]), supreme.id);
  assert.equal(alignedContextId("personal", supreme.id, [supreme, canales]), "personal");
  assert.equal(alignedContextId(canales.id, canales.id, [supreme, canales]), canales.id);
});

test("SB-092/101: collected includes the client card fee, and net matches Payouts You get", () => {
  assert.equal(paymentChargedCents(cardPayment), 1030);
  assert.equal(paymentNetCents(cardPayment), 960);
  assert.equal(sumCharged([cardPayment], "2027-01-01", "2027-01-01", dayOf, inSpan), 1030);
  assert.equal(last30NetCents([cardPayment], new Date("2027-01-01T20:00:00Z")), 960);
});
