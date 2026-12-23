import {
  MISSING_WORKFLOW_COPY,
  UNCONFIGURED_COPY,
  isMissingRoute,
  isUnconfigured,
  paymentRequired,
  type AiResult,
} from "./contract";

/** Listing drafts give up after 35 seconds so the button never stays stuck. */
export const LISTING_DRAFT_TIMEOUT_MS = 35_000;
export const LISTING_DRAFT_NOTE = "Draft only — review before posting";
export const LISTING_UNLOCK_COPY = "Unlock Stayblz AI to draft this. Nothing was generated.";
export const LISTING_DRAFT_TIMEOUT_COPY = "Stayblz AI took too long to draft this. Try again.";
export const LISTING_DRAFT_FAILED_COPY = "Stayblz AI could not draft this. Nothing was generated.";

export type ListingDraftKind = "listing" | "syndicate";

export type ListingDraftRequest = {
  horse: string;
  sire?: string;
  dam?: string;
  horseId?: string;
  kind: ListingDraftKind;
  name?: string;
  breed?: string;
  sex?: string;
  gender?: string;
  color?: string;
  age?: string | number;
  foaledYear?: string | number;
  price?: string | number;
  location?: string;
  category?: string;
  type?: string;
  discipline?: string;
  trainer?: string;
  status?: string;
  notes?: string;
  description?: string;
  height?: string | number;
};

function put(body: Record<string, string>, key: string, value: unknown) {
  if (value == null) return;
  const text = String(value).trim();
  if (text) body[key] = text;
}

export function listingDraftBody(input: ListingDraftRequest): Record<string, string> {
  const body: Record<string, string> = {
    horse: input.horse.trim(),
    sire: (input.sire ?? "").trim(),
    dam: (input.dam ?? "").trim(),
    kind: input.kind,
  };
  const horseId = (input.horseId ?? "").trim();
  if (horseId) body.horseId = horseId;
  put(body, "name", input.name ?? input.horse);
  put(body, "breed", input.breed);
  put(body, "sex", input.sex ?? input.gender);
  put(body, "gender", input.gender ?? input.sex);
  put(body, "color", input.color);
  put(body, "age", input.age);
  put(body, "foaledYear", input.foaledYear);
  put(body, "price", input.price);
  put(body, "location", input.location);
  put(body, "category", input.category ?? input.type);
  put(body, "type", input.type ?? input.category);
  put(body, "discipline", input.discipline);
  put(body, "trainer", input.trainer);
  put(body, "status", input.status);
  put(body, "notes", input.notes);
  put(body, "description", input.description);
  put(body, "height", input.height);
  return body;
}

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/** Keep paragraph breaks. Arrays become separate paragraphs. */
function paragraphText(value: unknown): string {
  if (typeof value === "string") return value.replace(/\r\n/g, "\n").trim();
  if (Array.isArray(value)) return value.map(paragraphText).filter(Boolean).join("\n\n");
  const obj = record(value);
  if (!obj) return "";
  return paragraphText(obj.description ?? obj.body ?? obj.draft ?? obj.text ?? obj.draftText);
}

function listingPayload(value: unknown): Record<string, unknown> | null {
  const root = record(value);
  if (!root) return null;
  return record(root.result) ?? record(root.draft) ?? root;
}

function clipDraft(text: string, max: number): string {
  const cleaned = text.replace(/\r\n/g, "\n").trim();
  if (!cleaned) return "";
  return cleaned.slice(0, Math.max(0, max));
}

function usableDraft(text: string, title: string, headline: string): string {
  if (!text) return "";
  if (title && text === title) return "";
  if (headline && text === headline) return "";
  return text;
}

/**
 * Read the full listing or update draft from the raw `/api/ai/listing` reply.
 * Prefer `description`, `body`, and `draft`. Never fill the box with only `headline` or `title`.
 */
export function listingDraftFromPayload(payload: unknown, max: number): string {
  const root = record(payload);
  if (!root) return typeof payload === "string" ? clipDraft(payload, max) : "";
  const obj = listingPayload(payload) ?? root;
  const title = paragraphText(obj.title) || paragraphText(root.title);
  const headline = paragraphText(obj.headline) || paragraphText(root.headline);
  const candidates = [
    paragraphText(obj.description),
    paragraphText(root.description),
    paragraphText(obj.body),
    paragraphText(root.body),
    typeof obj.draft === "string" || Array.isArray(obj.draft) ? paragraphText(obj.draft) : "",
    typeof root.draft === "string" || Array.isArray(root.draft) ? paragraphText(root.draft) : "",
    paragraphText(obj.draftText),
    paragraphText(root.draftText),
    paragraphText(obj.text),
    paragraphText(root.text),
  ];
  for (const candidate of candidates) {
    const text = usableDraft(candidate, title, headline);
    if (text) return clipDraft(text, max);
  }
  const summary = usableDraft(paragraphText(obj.summary) || paragraphText(root.summary), title, headline);
  if (summary) return clipDraft(summary, max);
  const sections = obj.sections ?? root.sections;
  if (Array.isArray(sections)) {
    const joined = sections
      .map((section) => paragraphText(record(section)?.body ?? record(section)?.text ?? record(section)?.content ?? section))
      .filter(Boolean)
      .join("\n\n");
    const text = usableDraft(joined, title, headline);
    if (text) return clipDraft(text, max);
  }
  return "";
}

/** Use only the server draft. Empty stays empty; nothing is invented to fill the box. */
export function listingDraftText(result: AiResult, max: number): string {
  const title = (result.title || "").trim();
  const summary = (result.summary || "").trim();
  const text = usableDraft(summary, title, "") || result.sections.map((section) => section.body).filter(Boolean).join("\n\n");
  return clipDraft(usableDraft(text, title, ""), max);
}

export function listingDraftTimedOut(reason: unknown): boolean {
  if (!reason || typeof reason !== "object") return false;
  const code = "code" in reason ? String((reason as { code?: unknown }).code ?? "") : "";
  if (code === "timeout") return true;
  const name = "name" in reason ? String((reason as { name?: unknown }).name ?? "") : "";
  return name === "AbortError" || name === "TimeoutError";
}

export function listingDraftError(reason: unknown): { payment: boolean; unlock: boolean; message: string } {
  if (paymentRequired(reason)) return { payment: true, unlock: false, message: "" };
  if (reason && typeof reason === "object" && "status" in reason && (reason as { status?: number }).status === 402) {
    return { payment: false, unlock: true, message: LISTING_UNLOCK_COPY };
  }
  if (isUnconfigured(reason)) return { payment: false, unlock: false, message: UNCONFIGURED_COPY };
  if (isMissingRoute(reason)) return { payment: false, unlock: false, message: MISSING_WORKFLOW_COPY };
  if (listingDraftTimedOut(reason)) return { payment: false, unlock: false, message: LISTING_DRAFT_TIMEOUT_COPY };
  const message =
    reason instanceof Error
      ? reason.message
      : reason && typeof reason === "object" && "message" in reason && typeof (reason as { message: unknown }).message === "string"
        ? (reason as { message: string }).message
        : "";
  return {
    payment: false,
    unlock: false,
    message: message || LISTING_DRAFT_FAILED_COPY,
  };
}
