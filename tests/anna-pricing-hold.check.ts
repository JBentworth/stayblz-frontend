import assert from "node:assert/strict";
import { test } from "node:test";
import { annaPricingHeld } from "../src/features/flags.ts";

test("Anna pricing stays hidden unless annaPricing is on and the offer is not held", () => {
  assert.equal(annaPricingHeld(false), true);
  assert.equal(annaPricingHeld(false, { pricingHeld: false }), true);
  assert.equal(annaPricingHeld(true, { pricingHeld: true }), true);
  assert.equal(annaPricingHeld(true), false);
  assert.equal(annaPricingHeld(true, { pricingHeld: false }), false);
});
