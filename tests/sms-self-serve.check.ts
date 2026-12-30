import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  SMS_NUMBER_PATH,
  SMS_NUMBER_STATUS_PATH,
  cleanAreaCode,
  parseSmsSelfServeProvision,
  parseSmsSelfServeRelease,
  parseSmsSelfServeStatus,
} from "../src/components/billing/stable/smsSelfServeApi.ts";
import { payShareTitle } from "../src/share/payOg.ts";
import { parsePayPreview } from "../src/share/payPreview.ts";

test("self-serve texting reads the backend boolean and the exact Vite switch", () => {
  const flags = readFileSync("src/features/flags.ts", "utf8");
  assert.match(flags, /smsSelfServeNumbers === true/);
  assert.match(flags, /VITE_FLAG_SMS_SELF_SERVE_NUMBERS/);
  assert.match(flags, /trim\(\) === "on"/);
});

test("the self-serve client matches backend PR 503 paths and shapes", () => {
  assert.equal(SMS_NUMBER_STATUS_PATH, "/api/workspace/billing/sms/number/status");
  assert.equal(SMS_NUMBER_PATH, "/api/workspace/billing/sms/number");
  assert.deepEqual(
    parseSmsSelfServeStatus({
      smsSelfServeNumbers: true,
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
    }),
    {
      smsSelfServeNumbers: true,
      hasNumber: false,
      from: null,
      status: "none",
      monthlyFeeCents: 500,
      priceCentsPerSegment: 5,
      hasPaymentMethod: false,
      hasConsent: false,
      missing: ["payment_method", "consent"],
      canProvision: true,
      canRelease: false,
      enforcePaywalls: false,
      termsVersion: "2026-12-17",
      priceSummary: "Stayblz Texting — $0.05 per text segment",
      billingMethodsPath: "/billing/methods",
    },
  );
  const ready = parseSmsSelfServeStatus({ hasNumber: true, from: "+18015550100", monthlyFeeCents: 500, priceCentsPerSegment: 5, missing: [] });
  assert.equal(ready.hasNumber, true);
  assert.equal(ready.from, "+18015550100");
  assert.deepEqual(parseSmsSelfServeProvision({ from: "+15055550177", alreadyAssigned: false, monthlyFeeCents: 500, status: "active" }), {
    from: "+15055550177",
    alreadyAssigned: false,
    monthlyFeeCents: 500,
    status: "active",
  });
  assert.deepEqual(parseSmsSelfServeRelease({ released: true, from: null, status: "none" }), {
    released: true,
    from: null,
    status: "none",
  });
  assert.equal(cleanAreaCode("801"), "801");
  assert.equal(cleanAreaCode(""), "");
  assert.equal(cleanAreaCode("80"), null);
  assert.equal(cleanAreaCode("105"), null);
});

test("pay link previews name the barn and invoice without the client", () => {
  const preview = parsePayPreview({
    barnName: "Supreme Q Racing",
    invoiceNumber: "SQR-0006",
    amountDueCents: 68000,
    dueOn: "2026-05-04",
    billTo: { name: "Saul Mendoza" },
  });
  assert.equal(payShareTitle(preview), "Supreme Q Racing invoice SQR-0006");
});
