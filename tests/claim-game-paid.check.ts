import assert from "node:assert/strict";
import { test } from "node:test";
import { subscriptionRequired } from "../src/claim-game/access.ts";
import {
  CLAIM_GAME_FREE_COPY,
  claimConsentCopy,
  claimGameCheckoutPlan,
  claimGameIsFree,
  claimHasBoardAccess,
  parseStatus,
  subscriptionPrice,
} from "../src/claim-game/parse.ts";

const freeStatus = {
  available: true,
  hasAccess: false,
  hasConsent: false,
  hasPaymentMethod: true,
  complimentary: false,
  planName: "Claim Game",
  priceCents: 9900,
  priceFormatted: "$99",
  interval: "month",
  consentVersion: "2026-12-18",
  consentText: "I agree Stayblz bills Claim Game at $99/month.",
  billingReturnPath: "/billing/methods?returnTo=/claim-game",
};

const paidLocked = {
  ...freeStatus,
  free: false,
  hasConsent: true,
  hasAccess: false,
  priceCents: 9900,
  priceFormatted: "$99/month",
  planId: "claim_game_pro",
  purchasable: true,
};

test("status without free stays on the free Claim Game beta", () => {
  const parsed = parseStatus(freeStatus);
  assert.equal(parsed?.free, true);
  assert.equal(claimGameIsFree(parsed), true);
  assert.equal(claimHasBoardAccess(parsed), true);
  assert.equal(subscriptionPrice(parsed ?? undefined), "Free");
  assert.equal(claimConsentCopy(parsed!), CLAIM_GAME_FREE_COPY);
});

test("paid status reads planId and priceCents and stays locked without access", () => {
  const parsed = parseStatus(paidLocked);
  assert.equal(parsed?.free, false);
  assert.equal(parsed?.planId, "claim_game_pro");
  assert.equal(parsed?.priceCents, 9900);
  assert.equal(claimGameIsFree(parsed), false);
  assert.equal(claimHasBoardAccess(parsed), false);
  assert.equal(subscriptionPrice(parsed ?? undefined), "$99/month");
  assert.equal(claimConsentCopy(parsed!), paidLocked.consentText);
  assert.deepEqual(claimGameCheckoutPlan(parsed), {
    id: "claim_game_pro",
    name: "Claim Game",
    amount: 9900,
    interval: "month",
  });
});

test("paid access opens the board; a missing plan cannot be bought", () => {
  const open = parseStatus({ ...paidLocked, hasAccess: true, subscriptionStatus: "active" });
  assert.equal(claimHasBoardAccess(open), true);
  assert.equal(claimGameCheckoutPlan(open), null);
  const missing = parseStatus({ ...paidLocked, planId: null, purchasable: false });
  assert.equal(missing?.planId, null);
  assert.equal(claimGameCheckoutPlan(missing), null);
  const mismatch = parseStatus({ ...paidLocked, purchasable: false });
  assert.equal(claimGameCheckoutPlan(mismatch), null);
});

test("402 SUBSCRIPTION_REQUIRED is a paid lock, not a consent prompt", () => {
  assert.equal(subscriptionRequired({ status: 402, code: "SUBSCRIPTION_REQUIRED" }), true);
  assert.equal(subscriptionRequired({ status: 402, code: "CONSENT_REQUIRED" }), false);
  assert.equal(subscriptionRequired({ status: 402, code: "PAYMENT_METHOD_REQUIRED" }), false);
});
