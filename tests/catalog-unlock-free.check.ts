import assert from "node:assert/strict";
import test from "node:test";
import { unlockQuoteFrom } from "../src/components/auction/saleCatalog.ts";

test("a checkout quote needs the page price and the card fee", () => {
  assert.equal(unlockQuoteFrom({ state: "page", charged: false }), null);
  assert.equal(unlockQuoteFrom({ state: "unavailable", charged: false, warnings: ["The official catalog did not return a page."] }), null);
  const quote = unlockQuoteFrom({
    state: "quote",
    clientSecret: "pi_test_secret",
    publishableKey: "pk_test_example",
    priceCents: 1500,
    cardFeeCents: 89,
    currency: "usd",
  });
  assert.deepEqual(quote, {
    clientSecret: "pi_test_secret",
    publishableKey: "pk_test_example",
    priceCents: 1500,
    currency: "USD",
    cardFeeCents: 89,
  });
});
