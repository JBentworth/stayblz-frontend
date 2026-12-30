import {
  ESIGN_CONSENT_TEXT,
  isSignatureDocumentType,
  isSignatureMethod,
  type SignatureDocumentType,
  type SignatureMethod,
} from "./signatureUi";
import type { ChallengeSignatureSubmitRequest } from "./types";

/** Live POST /api/challenge/signatures body. The API stores SHA-256 of documentText. */
export type LiveChallengeSignatureBody = {
  documentType: "stallion_agreement" | "nomination_rules" | "w9_certification";
  documentVersion: string;
  documentText: string;
  signerName: string;
  signatureMethod: SignatureMethod;
  signatureData: string;
  consentAccepted: boolean;
};

const LIVE_DOCUMENT_TYPES: Record<SignatureDocumentType, LiveChallengeSignatureBody["documentType"]> = {
  stallion_enrollment: "stallion_agreement",
  nomination_agreement: "nomination_rules",
  w9_certification: "w9_certification",
};

const UI_DOCUMENT_TYPES: Record<string, SignatureDocumentType> = {
  stallion_agreement: "stallion_enrollment",
  stallion_enrollment: "stallion_enrollment",
  nomination_rules: "nomination_agreement",
  nomination_agreement: "nomination_agreement",
  w9_certification: "w9_certification",
};

export function liveSignatureDocumentType(
  documentType: SignatureDocumentType,
): LiveChallengeSignatureBody["documentType"] {
  return LIVE_DOCUMENT_TYPES[documentType];
}

export function uiSignatureDocumentType(value: string | null | undefined): SignatureDocumentType | null {
  if (!value) return null;
  return UI_DOCUMENT_TYPES[value] ?? (isSignatureDocumentType(value) ? value : null);
}

export function challengeSignatureDocumentText(
  documentType: SignatureDocumentType,
  documentVersion: string,
): string {
  const version = documentVersion.trim() || "2026-v1";
  if (documentType === "stallion_enrollment") {
    return [
      `Stayblz Racing Challenge stallion enrollment agreement (${version}).`,
      "The stallion owner enrolls the named stallion in the Stayblz Racing Challenge and accepts the official Challenge rules for that version.",
      ESIGN_CONSENT_TEXT,
    ].join(" ");
  }
  if (documentType === "nomination_agreement") {
    return [
      `Stayblz Racing Challenge nomination rules agreement (${version}).`,
      "The nominator enters the named horse in the Stayblz Racing Challenge and accepts the official Challenge rules for that version.",
      ESIGN_CONSENT_TEXT,
    ].join(" ");
  }
  return [
    `Stayblz Racing Challenge W-9 certification (${version}).`,
    "The claimant certifies the tax information submitted for Challenge payouts.",
    ESIGN_CONSENT_TEXT,
  ].join(" ");
}

export function toLiveChallengeSignatureBody(body: ChallengeSignatureSubmitRequest): LiveChallengeSignatureBody {
  const signatureData =
    body.method === "typed"
      ? String(body.typedName ?? "").trim() || body.signerLegalName.trim()
      : String(body.signaturePng ?? "").trim();
  return {
    documentType: liveSignatureDocumentType(body.documentType),
    documentVersion: String(body.documentVersion ?? "").trim() || "2026-v1",
    documentText: challengeSignatureDocumentText(body.documentType, body.documentVersion),
    signerName: body.signerLegalName.trim(),
    signatureMethod: body.method,
    signatureData,
    consentAccepted: body.esignConsent === true,
  };
}

export function liveSignatureMethod(value: unknown): SignatureMethod | null {
  const method = typeof value === "string" ? value : "";
  return isSignatureMethod(method) ? method : null;
}
