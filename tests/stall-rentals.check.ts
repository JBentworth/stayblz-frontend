import assert from "node:assert/strict";
import { test } from "node:test";
import { dollarsToCents, moneyCents, balanceLine } from "../src/stall-rentals/money.ts";
import { ledgerBalance, monthlyCharge, parseBoard, parseRental } from "../src/stall-rentals/parse.ts";

const rental = {
  id: "rental-1",
  landlord: { id: "jason", name: "Jason Berry" },
  renter: { id: "canales", name: "Canales Racing Stables" },
  stall_count: 4,
  monthly_price_per_stall_cents: 17500,
  barn_name: "Canales Racing Stables",
  charges: [{ id: "c1", period: "2026-12", amount_cents: 70000, stall_count: 4, monthly_price_per_stall_cents: 17500 }],
  payments: [{ id: "p1", amount_cents: 30000, paid_on: "2026-12-05", method: "check", recorded_by: { id: "jason", name: "Jason Berry" } }],
};

test("price per stall is read from the rental, not a fixed $150", () => {
  const parsed = parseRental(rental);
  assert.equal(parsed?.monthlyPricePerStallCents, 17500);
  assert.equal(parsed?.monthlyChargeCents, 70000);
  assert.equal(parsed?.stallCount, 4);
  assert.equal(moneyCents(parsed!.monthlyPricePerStallCents), "$175.00");
});

test("balance is charges minus payments when the server omits it", () => {
  const parsed = parseRental(rental);
  assert.equal(parsed?.balanceCents, 40000);
  assert.equal(ledgerBalance(parsed!.charges, parsed!.payments), 40000);
  assert.equal(balanceLine(40000, "landlord"), "Owes you $400.00");
  assert.equal(balanceLine(40000, "renter"), "You owe $400.00");
  assert.equal(balanceLine(0, "renter"), "Paid up");
});

test("a rentals list splits landlord and renter for the signed-in member", () => {
  const board = parseBoard({ rentals: [rental] }, "canales");
  assert.equal(board.asLandlord.length, 0);
  assert.equal(board.asRenter.length, 1);
  assert.equal(board.asRenter[0].landlord.name, "Jason Berry");
});

test("dollar input becomes cents and rejects junk", () => {
  assert.equal(dollarsToCents("175.50"), 17550);
  assert.equal(dollarsToCents("$150"), 15000);
  assert.equal(dollarsToCents("abc"), null);
  assert.equal(monthlyCharge(3, 15000), 45000);
});
