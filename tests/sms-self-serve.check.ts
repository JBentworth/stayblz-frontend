import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ApiError } from "../src/api.ts";
import {
  SMS_NUMBER_PATH,
  SMS_NUMBER_STATUS_PATH,
  SMS_TEXTING_COPY,
  friendlySmsError,
  parseSmsSelfServeProvision,
  parseSmsSelfServeRelease,
  parseSmsSelfServeStatus,
  textingIsOn,
} from "../src/components/billing/stable/smsSelfServeApi.ts";
import { payShareTitle } from "../src/share/payOg.ts";
import { parsePayPreview } from "../src/share/payPreview.ts";

test("self-serve texting reads the backend boolean and the exact Vite switch", () => {
  const flags = readFileSync("src/features/flags.ts", "utf8");
  assert.match(flags, /smsSelfServeNumbers === true/);
  assert.match(flags, /VITE_FLAG_SMS_SELF_SERVE_NUMBERS/);
  assert.match(flags, /trim\(\) === "on"/);
});

test("the self-serve client matches backend PR 503 paths and pool shapes", () => {
  assert.equal(SMS_NUMBER_STATUS_PATH, "/api/workspace/billing/sms/number/status");
  assert.equal(SMS_NUMBER_PATH, "/api/workspace/billing/sms/number");
  assert.match(SMS_TEXTING_COPY, /\$5\/month plus per-text charges/);
  assert.match(SMS_TEXTING_COPY, /Stayblz numbers/);
  const off = parseSmsSelfServeStatus({
    smsSelfServeNumbers: true,
    mode: "pool",
    hasNumber: false,
    from: null,
    status: "none",
    monthlyFeeCents: 500,
    priceCentsPerSegment: 5,
    hasPaymentMethod: false,
    hasConsent: false,
    missing: ["payment_method", "consent", "nope"],
    canProvision: true,
    canRelease: false,
    enforcePaywalls: false,
    termsVersion: "2026-12-17",
    priceSummary: "Stayblz Texting — $0.05 per text segment",
    billingMethodsPath: "/billing/methods",
  });
  assert.equal(off.mode, "pool");
  assert.equal(off.from, null);
  assert.equal(textingIsOn(off), false);
  const on = parseSmsSelfServeStatus({
    mode: "pool",
    hasNumber: true,
    from: null,
    status: "active",
    canRelease: true,
    monthlyFeeCents: 500,
    priceCentsPerSegment: 5,
    missing: [],
  });
  assert.equal(on.from, null);
  assert.equal(on.hasNumber, true);
  assert.equal(on.mode, "pool");
  assert.equal(textingIsOn(on), true);
  assert.deepEqual(parseSmsSelfServeProvision({ mode: "pool", from: null, alreadyAssigned: false, monthlyFeeCents: 500, status: "active" }), {
    mode: "pool",
    from: null,
    alreadyAssigned: false,
    monthlyFeeCents: 500,
    status: "active",
  });
  assert.deepEqual(parseSmsSelfServeRelease({ released: true, from: null, status: "none" }), {
    released: true,
    from: null,
    status: "none",
  });
});

test("texting errors stay friendly and never show a raw code", () => {
  assert.equal(
    friendlySmsError(new ApiError(409, "SMS_POOL_EXHAUSTED", "SMS_POOL_EXHAUSTED"), "Texting couldn't be turned on."),
    "Stayblz has no free texting number for this client right now. Try again later.",
  );
  assert.equal(
    friendlySmsError(new ApiError(502, "order_failed", "order_failed"), "Texting couldn't be turned on."),
    "Texting couldn't be turned on. Try again.",
  );
  assert.equal(friendlySmsError(new Error("SMS_POOL_EXHAUSTED"), "Texting couldn't be turned on."), "Texting couldn't be turned on.");
});

test("pay link previews keep the main title until texting self-serve is on", () => {
  const preview = parsePayPreview({
    barnName: "Supreme Q Racing",
    invoiceNumber: "SQR-0006",
    amountDueCents: 68000,
    dueOn: "2026-05-04",
    billTo: { name: "Saul Mendoza" },
  });
  assert.equal(payShareTitle(preview), "Invoice SQR-0006 from Supreme Q Racing");
  assert.equal(payShareTitle(preview, true), "Supreme Q Racing invoice SQR-0006");
});
