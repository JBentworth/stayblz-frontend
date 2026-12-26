import { ChallengeApiError } from "./errors";
import { SIGNATURE_JSON_BODY_LIMIT } from "./signatureExport";
import { isSignatureDocumentType, isSignatureMethod, signatureDraftError } from "./signatureUi";
import type { ChallengeSignature, ChallengeSignatureList, ChallengeSignatureSubmitRequest } from "./types";

function nowIso(): string {
  return new Date().toISOString();
}

function mockHash(input: string): string {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `sha256:${(hash >>> 0).toString(16).padStart(8, "0")}${input.length.toString(16).padStart(4, "0")}`;
}

function seed(): ChallengeSignature[] {
  return [];
}

let store: ChallengeSignature[] = seed();

export function resetMockSignatures(): void {
  store = seed();
}

function clone(row: ChallengeSignature): ChallengeSignature {
  return { ...row };
}

export function mockMySignatures(): ChallengeSignatureList {
  return { signatures: store.map(clone) };
}

export function mockSubmitSignature(body: ChallengeSignatureSubmitRequest): { signature: ChallengeSignature } {
  if (!isSignatureDocumentType(body.documentType)) {
    throw new ChallengeApiError(400, "documentType is not accepted.", "invalid_document");
  }
  if (!isSignatureMethod(body.method)) {
    throw new ChallengeApiError(400, "method must be drawn or typed.", "invalid_method");
  }
  const error = signatureDraftError({
    signerLegalName: body.signerLegalName,
    method: body.method,
    signaturePng: body.signaturePng ?? null,
    typedName: body.typedName ?? "",
    esignConsent: Boolean(body.esignConsent),
  });
  if (error) throw new ChallengeApiError(400, error, "invalid_signature");
  if (JSON.stringify(body).length > SIGNATURE_JSON_BODY_LIMIT) {
    throw new ChallengeApiError(413, "That's too much to send at once. Try something shorter or smaller.", "too_large");
  }
  const signedAt = nowIso();
  const signature: ChallengeSignature = {
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `sig-${Date.now().toString(16)}`,
    documentType: body.documentType,
    documentVersion: String(body.documentVersion ?? "").trim() || "2026-v1",
    documentHash: mockHash(`${body.documentType}|${body.documentVersion}|${body.signerLegalName}|${body.method}|${signedAt}`),
    signerLegalName: body.signerLegalName.trim(),
    method: body.method,
    signedAt,
    esignConsent: true,
  };
  store = [signature, ...store.filter((row) => row.documentType !== signature.documentType)];
  return { signature: clone(signature) };
}

export function mockSignatureById(id: string): ChallengeSignature | null {
  return store.find((row) => row.id === id) ?? null;
}
