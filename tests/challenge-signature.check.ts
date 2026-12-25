import assert from "node:assert/strict";
import { test } from "node:test";
import { ChallengeApiError } from "../src/challenge/errors.ts";
import { mockMySignatures, mockSubmitSignature, resetMockSignatures } from "../src/challenge/mockSignatures.ts";
import { mockChallengeConfig, mockSlotScarcity } from "../src/challenge/mockStage3.ts";
import { parseChallengeSignature, parseChallengeSignatureList, parseSlotScarcity } from "../src/challenge/parse.ts";
import { ESIGN_CONSENT_TEXT, signatureDraftError } from "../src/challenge/signatureUi.ts";
import { MAX_STALLION_SLOTS, stallionSlotFillPct } from "../src/challenge/stallionCap.ts";

test("stallion cap defaults and mock scarcity use 50 founding slots", () => {
  assert.equal(MAX_STALLION_SLOTS, 50);
  assert.equal(mockChallengeConfig().maxStallionSlots, 50);
  assert.deepEqual(mockSlotScarcity(), {
    filled: 42,
    max: 50,
    open: 8,
    waitlistCount: 0,
    uncapped: true,
    wave: "founding_tier3",
    foundingFilled: 42,
    foundingMax: 50,
  });
  assert.equal(parseSlotScarcity({ filled: 42 }).max, 50);
  assert.equal(stallionSlotFillPct(42, 50), 84);
});

test("signature draft requires legal name, method payload, and ESIGN consent", () => {
  assert.match(ESIGN_CONSENT_TEXT, /ESIGN Act and UETA/);
  assert.equal(
    signatureDraftError({
      signerLegalName: "",
      method: "typed",
      signaturePng: null,
      typedName: "Jason Berry",
      esignConsent: true,
    }),
    "Enter the signer’s legal name.",
  );
  assert.equal(
    signatureDraftError({
      signerLegalName: "Jason Berry",
      method: "typed",
      signaturePng: null,
      typedName: "Jason Berry",
      esignConsent: false,
    }),
    "Confirm ESIGN/UETA consent before signing.",
  );
  assert.equal(
    signatureDraftError({
      signerLegalName: "Jason Berry",
      method: "drawn",
      signaturePng: null,
      typedName: "",
      esignConsent: true,
    }),
    "Draw your signature, or switch to Type signature.",
  );
  assert.equal(
    signatureDraftError({
      signerLegalName: "Jason Berry",
      method: "typed",
      signaturePng: null,
      typedName: "Jason Berry",
      esignConsent: true,
    }),
    "",
  );
});

test("mock signatures store typed and drawn receipts without keeping a DocuSign envelope", () => {
  resetMockSignatures();
  const typed = mockSubmitSignature({
    documentType: "nomination_agreement",
    documentVersion: "2026-v1",
    signerLegalName: "Jason Berry",
    method: "typed",
    typedName: "Jason Berry",
    esignConsent: true,
    esignConsentAt: "2026-12-25T12:00:00.000Z",
  });
  assert.equal(typed.signature.method, "typed");
  assert.equal(typed.signature.documentVersion, "2026-v1");
  assert.ok(typed.signature.documentHash);
  const drawn = mockSubmitSignature({
    documentType: "w9_certification",
    documentVersion: "2026-v1",
    signerLegalName: "Jason Berry",
    method: "drawn",
    signaturePng: "data:image/png;base64,aaa",
    esignConsent: true,
    esignConsentAt: "2026-12-25T12:01:00.000Z",
  });
  assert.equal(drawn.signature.method, "drawn");
  assert.equal(mockMySignatures().signatures.length, 2);
  assert.throws(
    () =>
      mockSubmitSignature({
        documentType: "nomination_agreement",
        documentVersion: "2026-v1",
        signerLegalName: "Jason Berry",
        method: "typed",
        typedName: "Jason Berry",
        esignConsent: false,
        esignConsentAt: "2026-12-25T12:02:00.000Z",
      }),
    (error: unknown) => error instanceof ChallengeApiError && error.code === "invalid_signature",
  );
  resetMockSignatures();
});

test("signature parsers read camelCase and snake_case receipts", () => {
  const parsed = parseChallengeSignature({
    id: "sig-1",
    document_type: "nomination_agreement",
    document_version: "2026-v1",
    document_hash: "sha256:abcd",
    signer_legal_name: "Jason Berry",
    method: "drawn",
    signed_at: "2026-12-25T12:00:00.000Z",
    esign_consent: true,
  });
  assert.equal(parsed?.documentHash, "sha256:abcd");
  const list = parseChallengeSignatureList({
    signatures: [
      {
        id: "sig-2",
        documentType: "w9_certification",
        documentVersion: "2026-v1",
        signerLegalName: "Jason Berry",
        method: "typed",
        signedAt: "2026-12-25T12:00:00.000Z",
      },
    ],
  });
  assert.equal(list.signatures[0].method, "typed");
});
