export const SIGNATURE_METHODS = ["drawn", "typed"] as const;
export type SignatureMethod = (typeof SIGNATURE_METHODS)[number];

export const SIGNATURE_DOCUMENT_TYPES = ["nomination_agreement", "stallion_enrollment", "w9_certification"] as const;
export type SignatureDocumentType = (typeof SIGNATURE_DOCUMENT_TYPES)[number];

export const NOMINATION_AGREEMENT_VERSION = "2026-v1";
export const STALLION_ENROLLMENT_VERSION = "2026-v1";
export const W9_CERTIFICATION_VERSION = "2026-v1";

export const ESIGN_CONSENT_TEXT =
  "I agree to use electronic records and signatures under the ESIGN Act and UETA. My electronic signature is the legal equivalent of my handwritten signature on this document.";

export type ChallengeSignatureDraft = {
  signerLegalName: string;
  method: SignatureMethod;
  signaturePng: string | null;
  typedName: string;
  esignConsent: boolean;
};

export function isSignatureMethod(value: string | null | undefined): value is SignatureMethod {
  return value === "drawn" || value === "typed";
}

export function isSignatureDocumentType(value: string | null | undefined): value is SignatureDocumentType {
  return !!value && (SIGNATURE_DOCUMENT_TYPES as readonly string[]).includes(value);
}

export function signatureDraftError(draft: ChallengeSignatureDraft): string {
  const name = draft.signerLegalName.trim();
  if (name.length < 2) return "Enter the signer’s legal name.";
  if (!draft.esignConsent) return "Confirm ESIGN/UETA consent before signing.";
  if (draft.method === "drawn") {
    if (!draft.signaturePng || !draft.signaturePng.startsWith("data:image/png")) {
      return "Draw your signature, or switch to Type signature.";
    }
    return "";
  }
  if (draft.typedName.trim().length < 2) return "Type your legal name to create a signature.";
  return "";
}

export function methodLabel(method: SignatureMethod): string {
  return method === "drawn" ? "Drawn signature" : "Typed signature";
}
