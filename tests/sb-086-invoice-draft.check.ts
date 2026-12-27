import assert from "node:assert/strict";
import test from "node:test";
import { invoiceDraftIsEmpty, invoiceDraftRowIsBlank } from "../src/components/billing/stable/invoiceDraft.ts";

const blankRow = (key = "r1") => ({ key, category: "training", description: "", quantity: "1", price: "", taxable: false, horseId: "", serviceOn: "", shareBps: null, chargeId: null });
const blankForm = () => ({ clientId: "", dueOn: "", memo: "", taxRate: "", allowCard: true, allowBank: true, rows: [blankRow()] });

test("SB-086: an untouched new invoice is empty even after payment defaults switch off", () => {
  assert.equal(invoiceDraftIsEmpty(blankForm()), true);
  // What the old bug stored: card/bank turned off by the barn's payment setup, and a later row key.
  assert.equal(invoiceDraftIsEmpty({ ...blankForm(), allowCard: false, allowBank: false, rows: [blankRow("r7")] }), true);
  assert.equal(invoiceDraftIsEmpty({ ...blankForm(), rows: [] }), true);
  assert.equal(invoiceDraftIsEmpty(null), true);
  assert.equal(invoiceDraftIsEmpty({}), true);
});

test("SB-086: a client the page opened with (?clientId=) is not something the person typed", () => {
  assert.equal(invoiceDraftIsEmpty({ ...blankForm(), clientId: "c1" }, "c1"), true);
  assert.equal(invoiceDraftIsEmpty({ ...blankForm(), clientId: "c1" }), false);
  assert.equal(invoiceDraftIsEmpty({ ...blankForm(), clientId: "c2" }, "c1"), false);
});

test("SB-086: anything the person entered keeps the draft", () => {
  assert.equal(invoiceDraftIsEmpty({ ...blankForm(), dueOn: "2027-01-15" }), false);
  assert.equal(invoiceDraftIsEmpty({ ...blankForm(), memo: "December board" }), false);
  assert.equal(invoiceDraftIsEmpty({ ...blankForm(), taxRate: "7" }), false);
  assert.equal(invoiceDraftIsEmpty({ ...blankForm(), rows: [blankRow(), blankRow("r2")] }), false);
  for (const patch of [
    { description: "Day rate" },
    { price: "95.00" },
    { quantity: "3" },
    { category: "board" },
    { taxable: true },
    { horseId: "h1" },
    { serviceOn: "2026-12-20" },
    { shareBps: 5000 },
    { chargeId: "ch1" },
  ]) {
    assert.equal(invoiceDraftRowIsBlank({ ...blankRow(), ...patch }), false, JSON.stringify(patch));
    assert.equal(invoiceDraftIsEmpty({ ...blankForm(), rows: [{ ...blankRow(), ...patch }] }), false, JSON.stringify(patch));
  }
  assert.equal(invoiceDraftIsEmpty({ ...blankForm(), memo: "   " }), true);
});
