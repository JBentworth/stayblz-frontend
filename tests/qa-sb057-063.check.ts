import assert from "node:assert/strict";
import { test } from "node:test";
import { DELETION_PREVIEW_TIMEOUT_MS } from "../src/account/deletion.ts";
import { consentDetailLine, friendlyConsentText } from "../src/components/billing/consentCopy.ts";
import { isTopEarner, listedEarningsCents, money } from "../src/components/community/api.ts";

test("deletion preview timeout stays bounded", () => {
  assert.equal(DELETION_PREVIEW_TIMEOUT_MS, 8_000);
});

test("consent copy uses dollars, one date style, and no raw slug", () => {
  assert.equal(
    friendlyConsentText("Credit-card processing fee 30 cents on a 1000 cent invoice."),
    "Credit-card processing fee $0.30 on a $10.00 invoice.",
  );
  assert.equal(friendlyConsentText("Starts 2026-12-17"), "Starts Dec 17, 2026");
  const line = consentDetailLine({
    title: "Card processing fee",
    stableName: "Stayblz",
    priceSummary: "Credit-card processing fee 30 cents on a 1000 cent invoice.",
    termsVersion: "card-surcharge",
    acceptedAt: "2026-12-26T18:00:00Z",
    status: "saved",
  });
  assert.match(line, /\$0\.30/);
  assert.match(line, /\$10\.00/);
  assert.match(line, /Dec 26, 2026/);
  assert.doesNotMatch(line, /card-surcharge/);
  assert.doesNotMatch(line, /2026-12-26/);
  assert.doesNotMatch(line, /\bcents\b/);
});

test("top earners use listed cents and skip $0-ish amounts", () => {
  assert.equal(listedEarningsCents({ earnings_cents: 200 }), 200);
  assert.equal(listedEarningsCents({ earningsCents: null }), null);
  assert.equal(isTopEarner(0), false);
  assert.equal(isTopEarner(2), false);
  assert.equal(isTopEarner(200), true);
  assert.equal(money(200, true), "$2");
});
