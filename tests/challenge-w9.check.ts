import assert from "node:assert/strict";
import { test } from "node:test";
import { ChallengeApiError } from "../src/challenge/errors.ts";
import { mockPayoutLedger } from "../src/challenge/mockStage3.ts";
import { mockSubmitSignature, resetMockSignatures } from "../src/challenge/mockSignatures.ts";
import { mockAdminW9, mockMyW9, mockReviewW9, mockSubmitW9, resetMockW9 } from "../src/challenge/mockW9.ts";
import { parseChallengeW9, parseChallengeW9Me } from "../src/challenge/parse.ts";
import {
  maskTinLast4,
  normalizeW9LlcTaxClass,
  normalizeW9TaxClassification,
  tinLast4Error,
  tinLast4FromInput,
  toBackendW9Submit,
  w9FormError,
  w9FormErrors,
  w9HoldRequired,
  w9Pill,
  w9SignatureIsFresh,
} from "../src/challenge/w9Ui.ts";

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

test("W-9 classification mapping sends backend c_corp, s_corp, and LLC classes", () => {
  assert.equal(normalizeW9TaxClassification("c_corporation"), "c_corp");
  assert.equal(normalizeW9TaxClassification("s_corporation"), "s_corp");
  assert.equal(normalizeW9TaxClassification("c_corp"), "c_corp");
  assert.equal(normalizeW9LlcTaxClass("C"), "c_corp");
  assert.equal(normalizeW9LlcTaxClass("S"), "s_corp");
  assert.equal(normalizeW9LlcTaxClass("P"), "partnership");
  assert.deepEqual(
    toBackendW9Submit({
      legalName: "Jason Berry",
      taxClassification: "c_corporation",
      addressLine1: "100 Main",
      city: "Ada",
      state: "OK",
      postalCode: "74820",
      tinType: "ssn",
      tinLast4: "6789",
      signatureId: "sig-1",
    }),
    {
      legalName: "Jason Berry",
      taxClassification: "c_corp",
      llcTaxClass: undefined,
      addressLine1: "100 Main",
      city: "Ada",
      state: "OK",
      postalCode: "74820",
      tinType: "ssn",
      tinLast4: "6789",
      signatureId: "sig-1",
    },
  );
  assert.equal(
    toBackendW9Submit({
      taxClassification: "llc",
      llcTaxClass: "S",
    }).llcTaxClass,
    "s_corp",
  );
});

test("TIN paste keeps the last 4 digits and masks the display", () => {
  assert.equal(tinLast4FromInput("123-45-6789"), "6789");
  assert.equal(tinLast4FromInput("123456789"), "6789");
  assert.equal(tinLast4FromInput("12-3456789"), "6789");
  assert.equal(tinLast4FromInput("6789"), "6789");
  assert.equal(maskTinLast4("6789", "ssn"), "***-**-6789");
  assert.equal(maskTinLast4("6789", "ein"), "**-***6789");
});

test("W-9 form lists every validation error and enforces DB length limits", () => {
  const errors = w9FormErrors({
    legalName: "A".repeat(256),
    businessName: "B".repeat(256),
    taxClassification: "",
    llcTaxClass: "",
    addressLine1: "C".repeat(256),
    city: "D".repeat(129),
    state: "",
    postalCode: "",
    tinType: "",
    tinLast4: "",
  });
  assert.ok(errors.length > 1);
  assert.ok(errors.some((item) => /Legal name must be 255/.test(item)));
  assert.ok(errors.some((item) => /Business name must be 255/.test(item)));
  assert.ok(errors.some((item) => /Address must be 255/.test(item)));
  assert.ok(errors.some((item) => /City must be 128/.test(item)));
  assert.ok(errors.some((item) => /tax classification/.test(item)));
  assert.ok(errors.some((item) => /ZIP/.test(item)));
});

test("rejected W-9 requires a signature created after the rejection", () => {
  assert.equal(
    w9SignatureIsFresh({
      signatureId: "sig-old",
      signedAt: "2026-12-20T12:00:00.000Z",
      rejectedSignatureId: "sig-old",
      rejectedAt: "2026-12-21T12:00:00.000Z",
    }),
    false,
  );
  assert.equal(
    w9SignatureIsFresh({
      signatureId: "sig-new",
      signedAt: "2026-12-22T12:00:00.000Z",
      rejectedSignatureId: "sig-old",
      rejectedAt: "2026-12-21T12:00:00.000Z",
    }),
    true,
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
  assert.equal(parsed?.llcTaxClass, "s_corp");
  const backend = parseChallengeW9({
    id: "w9-3",
    userId: "user-1",
    legalName: "Jason Berry",
    taxClassification: "c_corporation",
    addressLine1: "100 Main",
    city: "Ada",
    state: "ok",
    postalCode: "74820",
    tinType: "ssn",
    tinLast4: "4412",
    status: "submitted",
  });
  assert.equal(backend?.taxClassification, "c_corp");
  assert.equal(backend?.claimantUserId, "user-1");
  assert.equal(parseChallengeW9({ id: "w9-2", legalName: "Jason Berry", taxClassification: "individual", tinType: "ssn", tinLast4: "123456789" }), null);
  assert.equal(parseChallengeW9Me({ w9: null }), null);
});
