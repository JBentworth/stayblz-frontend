import assert from "node:assert/strict";
import { test } from "node:test";
import { dayLabel, dollarsToCents, moneyCents, balanceLine } from "../src/stall-rentals/money.ts";
import { ledgerBalance, monthlyCharge, parseBoard, parseRental, parseRentalPayload } from "../src/stall-rentals/parse.ts";

const rental = {
  id: "rental-1",
  role: "renter",
  landlordUserId: "jason",
  landlordName: "Jason Berry",
  renterUserId: "canales",
  renterName: "Canales Racing Stables",
  stallCount: 4,
  priceCentsPerStall: 15000,
  monthlyAmountCents: 60000,
  notes: "",
  totals: { balanceCents: 30000 },
};

test("backend rental fields keep a per-rental price, including the $150 example", () => {
  const parsed = parseRental(rental);
  assert.equal(parsed?.monthlyPricePerStallCents, 15000);
  assert.equal(parsed?.monthlyChargeCents, 60000);
  assert.equal(parsed?.stallCount, 4);
  assert.equal(parsed?.landlord.name, "Jason Berry");
  assert.equal(parsed?.renter.name, "Canales Racing Stables");
  assert.equal(moneyCents(parsed!.monthlyPricePerStallCents), "$150.00");
});

test("detail payload reads charges, payments, and totals from backend PR 195", () => {
  const parsed = parseRentalPayload({
    rental,
    charges: [{ id: "c1", periodStart: "2026-12-01", periodEnd: "2026-12-31", stallCount: 4, priceCentsPerStall: 15000, amountCents: 60000 }],
    payments: [{ id: "p1", amountCents: 30000, paidOn: "2026-12-05", method: "check", direction: "renter_to_landlord", recordedBy: "jason", note: "Partial December" }],
    totals: { chargedCents: 60000, paidCents: 30000, returnedCents: 0, balanceCents: 30000 },
  });
  assert.equal(parsed?.charges[0].period, "2026-12");
  assert.equal(parsed?.payments[0].method, "check");
  assert.equal(parsed?.balanceCents, 30000);
  assert.equal(ledgerBalance(parsed!.charges, parsed!.payments), 30000);
  assert.equal(dayLabel("2026-12-05"), "Dec 5, 2026");
  assert.equal(balanceLine(30000, "landlord"), "Owes you $300.00");
  assert.equal(balanceLine(30000, "renter"), "You owe $300.00");
});

test("a rentals list splits landlord and renter for the signed-in member", () => {
  const board = parseBoard({ asLandlord: [], asRenter: [rental], rentals: [rental] }, "canales");
  assert.equal(board.asLandlord.length, 0);
  assert.equal(board.asRenter.length, 1);
  assert.equal(board.asRenter[0].landlord.name, "Jason Berry");
});

test("dollar input becomes cents and rejects junk", () => {
  assert.equal(dollarsToCents("175.50"), 17550);
  assert.equal(dollarsToCents("$150"), 15000);
  assert.equal(dollarsToCents("abc"), null);
  assert.equal(monthlyCharge(4, 15000), 60000);
});
