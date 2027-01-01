import assert from "node:assert/strict";
import { test } from "node:test";
import { ChallengeApiError } from "../src/challenge/errors.ts";
import { mockPayoutLedger } from "../src/challenge/mockStage3.ts";
import { mockSubmitSignature, resetMockSignatures } from "../src/challenge/mockSignatures.ts";
import { mockAdminW9, mockMyW9, mockReviewW9, mockSubmitW9, resetMockW9 } from "../src/challenge/mockW9.ts";
import { parseChallengeW9, parseChallengeW9Me } from "../src/challenge/parse.ts";
import { tinLast4Error, w9FormError, w9HoldRequired, w9Pill } from "../src/challenge/w9Ui.ts";

test("W-9 pills hold payouts until the form is verified", () => {
  assert.deepEqual(w9Pill("not_started"), { text: "Held · W-9 required", tone: "warn" });
  assert.deepEqual(w9Pill("pending_review"), { text: "Held · W-9 required", tone: "warn" });
  assert.deepEqual(w9Pill("submitted"), { text: "Held · W-9 required", tone: "warn" });
  assert.deepEqual(w9Pill("verified"), { text: "W-9 on file", tone: "ok" });
  assert.equal(w9HoldRequired("complete"), false);
});

test("W-9 form accepts last 4 TIN digits and rejects a full SSN", () => {
  assert.equal(tinLast4Error("1234"), "");
  assert.match(tinLast4Error("123456789"), /last 4 digits/);
  assert.equal(
    w9FormError({
      legalName: "Jason Berry",
      businessName: "",
      taxClassification: "individual",
      llcTaxClass: "",
      addressLine1: "100 Main",
      city: "Ada",
      state: "OK",
      postalCode: "74820",
      tinType: "ssn",
      tinLast4: "6789",
    }),
    "",
  );
});

test("mock W-9 submit stores last 4 only and admin review updates the ledger", () => {
  resetMockSignatures();
  resetMockW9();
  const before = mockPayoutLedger("2026-Q4");
  assert.equal(before.horses[0].stakeholders.find((row) => row.role === "owner")?.w9Status, "not_started");
  assert.equal(before.horses[0].stakeholders.find((row) => row.role === "stallion")?.w9Status, "verified");
  const signature = mockSubmitSignature({
    documentType: "w9_certification",
    documentVersion: "2026-v1",
    signerLegalName: "Jason Berry",
    method: "typed",
    typedName: "Jason Berry",
    esignConsent: true,
    esignConsentAt: "2026-12-25T12:00:00.000Z",
  }).signature;
  assert.throws(
    () =>
      mockSubmitW9({
        legalName: "Jason Berry",
        taxClassification: "individual",
        addressLine1: "100 Main",
        city: "Ada",
        state: "OK",
        postalCode: "74820",
        tinType: "ssn",
        tinLast4: "123456789",
        signatureId: signature.id,
      }),
    (error: unknown) => error instanceof ChallengeApiError && error.code === "invalid_w9",
  );
  const saved = mockSubmitW9({
    legalName: "Jason Berry",
    businessName: "Berry Racing",
    taxClassification: "individual",
    addressLine1: "100 Main",
    city: "Ada",
    state: "ok",
    postalCode: "74820",
    tinType: "ssn",
    tinLast4: "6789",
    signatureId: signature.id,
  });
  assert.equal(saved.w9.tinLast4, "6789");
  assert.equal(saved.w9.status, "pending_review");
  assert.equal(mockMyW9().w9?.legalName, "Jason Berry");
  assert.equal(mockPayoutLedger("2026-Q4").horses[0].stakeholders.find((row) => row.role === "owner")?.w9Status, "pending_review");
  const pending = mockAdminW9("pending_review");
  assert.ok(pending.submissions.some((row) => row.legalName === "Jason Berry"));
  const reviewed = mockReviewW9(saved.w9.id, { decision: "verified", notes: "Last four matches the signed certification." });
  assert.equal(reviewed.w9.status, "verified");
  assert.equal(mockPayoutLedger("2026-Q4").horses[1].stakeholders.find((row) => row.role === "owner")?.w9Status, "verified");
  resetMockW9();
  resetMockSignatures();
});

test("W-9 parsers keep last 4 and drop incomplete TIN rows", () => {
  const parsed = parseChallengeW9({
    id: "w9-1",
    legalName: "Jason Berry",
    taxClassification: "llc",
    llcTaxClass: "S",
    addressLine1: "100 Main",
    city: "Ada",
    state: "ok",
    postalCode: "74820",
    tinType: "ein",
    tinLast4: "4412",
    status: "pending_review",
  });
  assert.equal(parsed?.tinLast4, "4412");
  assert.equal(parsed?.state, "OK");
  assert.equal(parseChallengeW9({ id: "w9-2", legalName: "Jason Berry", taxClassification: "individual", tinType: "ssn", tinLast4: "123456789" }), null);
  assert.equal(parseChallengeW9Me({ w9: null }), null);
});
