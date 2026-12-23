import {
  MISSING_WORKFLOW_COPY,
  UNCONFIGURED_COPY,
  isMissingRoute,
  isUnconfigured,
  paymentRequired,
  type AiResult,
} from "./contract";

/** Listing drafts share the backend's 50s combined budget, so the client waits a full minute. */
export const LISTING_DRAFT_TIMEOUT_MS = 60_000;
export const LISTING_DRAFT_NOTE = "Draft only — review before posting";
export const LISTING_UNLOCK_COPY = "Unlock Stayblz AI to draft this. Nothing was generated.";

export type ListingDraftKind = "listing" | "syndicate";

export type ListingDraftRequest = {
  horse: string;
  sire?: string;
  dam?: string;
  horseId?: string;
  kind: ListingDraftKind;
};

export function listingDraftBody(input: ListingDraftRequest): Record<string, string> {
  const body: Record<string, string> = {
    horse: input.horse.trim(),
    sire: (input.sire ?? "").trim(),
    dam: (input.dam ?? "").trim(),
    kind: input.kind,
  };
  const horseId = (input.horseId ?? "").trim();
  if (horseId) body.horseId = horseId;
  return body;
}

/** Use only the server draft. Empty stays empty; nothing is invented to fill the box. */
export function listingDraftText(result: AiResult, max: number): string {
  const text = (result.summary || result.sections.map((section) => section.body).filter(Boolean).join("\n\n")).trim();
  return text.slice(0, Math.max(0, max));
}

export function listingDraftError(reason: unknown): { payment: boolean; unlock: boolean; message: string } {
  if (paymentRequired(reason)) return { payment: true, unlock: false, message: "" };
  if (reason && typeof reason === "object" && "status" in reason && (reason as { status?: number }).status === 402) {
    return { payment: false, unlock: true, message: LISTING_UNLOCK_COPY };
  }
  if (isUnconfigured(reason)) return { payment: false, unlock: false, message: UNCONFIGURED_COPY };
  if (isMissingRoute(reason)) return { payment: false, unlock: false, message: MISSING_WORKFLOW_COPY };
  const message =
    reason instanceof Error
      ? reason.message
      : reason && typeof reason === "object" && "message" in reason && typeof (reason as { message: unknown }).message === "string"
        ? (reason as { message: string }).message
        : "";
  return {
    payment: false,
    unlock: false,
    message: message || "Stayblz AI could not draft this. Nothing was generated.",
  };
}
