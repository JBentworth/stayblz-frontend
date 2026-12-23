import { zoneParts } from "../appTime";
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

/** Facts `/api/ai/listing` reads through `enteredListingFacts` and nearby aliases. */
export type ListingDraftFacts = {
  sire?: string;
  dam?: string;
  damSire?: string;
  sex?: string;
  gender?: string;
  breed?: string;
  foaledYear?: number | string | null;
  year?: number | string | null;
  age?: number | string | null;
  color?: string;
  location?: string;
  description?: string;
  price?: number | string | null;
  trainer?: string;
  status?: string;
  type?: string;
  category?: string;
  discipline?: string;
  notes?: string;
  height?: string;
  heightIn?: number | string | null;
};

export type ListingDraftRequest = ListingDraftFacts & {
  horse: string;
  horseId?: string;
  kind: ListingDraftKind;
};

export type ListingDraftPayload = Record<string, string | number>;

function whole(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}

function putText(body: ListingDraftPayload, key: string, value: unknown) {
  const text = String(value ?? "").trim();
  if (text) body[key] = text;
}

/** Trim a Feed or share cue. Blank or whitespace-only text is omitted so `/api/ai/listing` does not see empty notes. */
export function listingCueNotes(value: string | undefined | null): string | undefined {
  const notes = String(value ?? "").trim();
  return notes || undefined;
}

function putNumber(body: ListingDraftPayload, key: string, value: unknown) {
  const next = whole(value);
  if (next != null) body[key] = next;
}

/** Marketplace age is whole years. `/api/ai/listing` only keeps foaledYear when it is an integer. */
export function foaledYearFromAge(age: number | string | null | undefined, nowYear = zoneParts().year): number | null {
  const years = whole(age);
  if (years == null || years < 0 || years > 50) return null;
  return nowYear - years;
}

function listingPrice(value: unknown): number | string | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return Math.round(value);
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const digits = raw.replace(/[^\d.]/g, "");
  const amount = Number(digits);
  if (Number.isFinite(amount) && amount > 0) return Math.round(amount);
  return raw;
}

/**
 * Body for `POST /api/ai/listing`. Sends every populated horse fact the writer reads:
 * name, sire, dam, sex, breed, foaledYear, color, location, description, price, trainer, status,
 * plus Marketplace category, discipline, notes, and height when those were filled in.
 */
export function listingDraftBody(input: ListingDraftRequest): ListingDraftPayload {
  const horse = input.horse.trim();
  const body: ListingDraftPayload = {
    horse,
    name: horse,
    horseName: horse,
    kind: input.kind,
  };
  putText(body, "horseId", input.horseId);
  putText(body, "sire", input.sire);
  putText(body, "dam", input.dam);
  putText(body, "damSire", input.damSire);
  putText(body, "sex", input.sex || input.gender);
  putText(body, "gender", input.gender || input.sex);
  putText(body, "breed", input.breed);
  putText(body, "color", input.color);
  putText(body, "location", input.location);
  putText(body, "description", input.description);
  putText(body, "trainer", input.trainer);
  putText(body, "status", input.status);
  putText(body, "type", input.type || input.category);
  putText(body, "category", input.category || input.type);
  putText(body, "discipline", input.discipline);
  putText(body, "notes", input.notes);
  putText(body, "height", input.height);
  putNumber(body, "heightIn", input.heightIn);
  putNumber(body, "age", input.age);
  const foaledYear = whole(input.foaledYear) ?? whole(input.year) ?? foaledYearFromAge(input.age);
  if (foaledYear != null) {
    body.foaledYear = foaledYear;
    body.year = foaledYear;
  }
  const price = listingPrice(input.price);
  if (price != null) body.price = price;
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
