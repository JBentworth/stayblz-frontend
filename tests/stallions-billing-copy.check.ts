import assert from "node:assert/strict";
import { test } from "node:test";
import { stallionsUnderWorkText } from "../src/components/stallions/underWorkCopy.ts";

const unknown = { known: false, live: false, provider: "test", label: "Stayblz test processor" };
const testMode = { known: true, live: false, provider: "test", label: "Stayblz test processor" };
const liveStripe = { known: true, live: true, provider: "stripe", label: "Stripe" };
const liveOther = { known: true, live: true, provider: "newpay", label: "Newpay" };

test("unknown billing mode never claims test mode or live Stripe", () => {
  const text = stallionsUnderWorkText(unknown);
  assert.match(text, /until US results arrive/);
  assert.doesNotMatch(text, /test mode/i);
  assert.doesNotMatch(text, /no real money/i);
  assert.doesNotMatch(text, /live Stripe/i);
});

test("explicit test mode keeps the no-real-money featuring note", () => {
  const text = stallionsUnderWorkText(testMode);
  assert.match(text, /Stayblz Billing's test mode \(no real money\)/);
});

test("live Stripe billing uses production featuring copy", () => {
  const text = stallionsUnderWorkText(liveStripe);
  assert.match(text, /charged through Stayblz Billing with live Stripe/);
  assert.doesNotMatch(text, /test mode/i);
  assert.doesNotMatch(text, /no real money/i);
});

test("another live processor names that processor and skips test-mode wording", () => {
  const text = stallionsUnderWorkText(liveOther);
  assert.match(text, /charged through Stayblz Billing with Newpay/);
  assert.doesNotMatch(text, /test mode/i);
  assert.doesNotMatch(text, /no real money/i);
});
