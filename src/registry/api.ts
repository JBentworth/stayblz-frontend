/**
 * Registry filings. The document list matches registry_documents.json.
 * The backend serves it from the registry-filings routes on the care-network branch.
 */
import { ApiError, api, apiUpload } from "../api";
import { zoneParts } from "../appTime";
import { racingAgeYears } from "../share/racingAge";

export type RegistryDestination = {
  portal?: string | null;
  mail?: string | null;
  email?: string | null;
};

export type RegistryDocument = {
  id: string;
  registry: string;
  breed: string;
  document: string;
  category: string;
  officialLink: string;
  whoSigns: string;
  attachments: string[];
  /** Confirmed amount text, or null when the registry has not published one. */
  fees: string | null;
  deadlines: string;
  destination: RegistryDestination;
  prefillFields?: string[];
  notes?: string[];
  confidence?: string;
  /** Present only when the registry document includes a rush price. Absent means Regular, and the owner checks the fee. */
  rush?: {
    usd?: number;
    amount?: number;
    surchargeUsd?: number;
    shipping?: { id?: string; label?: string; usd?: number; amount?: number }[];
  } | number | null;
};

export type RushOffer = {
  usd: number;
  shipping: { id: string; label: string; usd: number }[];
};

/** Rush only when the document names a price. A missing field is not a guess. */
export function rushOffer(doc: RegistryDocument): RushOffer | null {
  const raw = doc.rush;
  if (raw == null) return null;
  if (typeof raw === "number") return raw > 0 ? { usd: raw, shipping: [] } : null;
  const usd = [raw.usd, raw.amount, raw.surchargeUsd].find((n): n is number => typeof n === "number" && n > 0);
  if (usd === undefined) return null;
  const shipping = (raw.shipping ?? []).flatMap((row) => {
    const id = row?.id?.trim() ?? "";
    const label = row?.label?.trim() ?? "";
    const rowUsd = typeof row?.usd === "number" ? row.usd : row?.amount;
    if (!id || !label || typeof rowUsd !== "number") return [];
    return [{ id, label, usd: rowUsd }];
  });
  return { usd, shipping };
}

export type FilingStatus = "draft" | "ready_to_sign" | "submitted" | "confirmed";

export type RegistryFiling = {
  id: string;
  horseId: string;
  documentId: string;
  status: FilingStatus;
  draft: Record<string, string>;
  markingsConfirmed: boolean;
  createdAt: string;
};

export const FILING_LABEL: Record<FilingStatus, string> = {
  draft: "Draft",
  ready_to_sign: "Ready to sign",
  submitted: "Submitted",
  confirmed: "Confirmed",
};

export const PHOTO_SLOTS = [
  ["front", "Front"],
  ["rear", "Rear"],
  ["left", "Left side"],
  ["right", "Right side"],
  ["three-quarter", "Three-quarter"],
] as const;

/** Front, rear, and both sides. Three-quarter is optional and never blocks Ready to sign. */
export const REQUIRED_PHOTO_SLOTS = PHOTO_SLOTS.filter(([id]) => id !== "three-quarter");

export const PHOTO_ISSUE_LABEL = {
  legs_hidden: "Legs or hooves are cut off",
  dirty_or_blanketed: "Blanket, wraps, boots, or heavy mud",
  blurry: "Too blurry to read the markings",
  wrong_angle: "Not a straight-on view",
  too_dark: "Too dark",
} as const;

export type PhotoIssue = keyof typeof PHOTO_ISSUE_LABEL;

const JC_FEES = "https://registry.jockeyclub.com";
const AQHA_FEES = "https://www.aqha.com/aqha-fees";

export function officialUrl(link: string | undefined): string | null {
  if (!link) return null;
  const match = link.match(/https?:\/\/[^\s)]+/);
  return match ? match[0].replace(/[.,;]+$/, "") : null;
}

export function filingEmail(email: string | null | undefined): string | null {
  if (!email || /not documented as a filing channel/i.test(email)) return null;
  const match = email.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return match ? match[0] : null;
}

export function ageMonths(foaledYear: number | null, nowYear = zoneParts().year, nowMonth = zoneParts().month): number | null {
  if (!foaledYear) return null;
  const years = racingAgeYears(foaledYear, nowYear);
  if (years == null) return null;
  return years * 12 + (nowMonth - 1);
}

export function feeHref(breed: string): string {
  return /quarter/i.test(breed) ? AQHA_FEES : JC_FEES;
}

/** A confirmed age tier, otherwise the owner checks the live schedule. */
export function feeLine(doc: RegistryDocument, months: number | null = null): string {
  const feeText = typeof doc.fees === "string" ? doc.fees : "";
  const confirmed = (doc.confidence ?? "").toLowerCase().startsWith("confirmed");
  if (doc.id === "aqha-registration-application" && confirmed && months !== null) {
    if (months < 7) return "$50 member, from foaling through the 7-month date";
    if (months < 12) return "$75 member, through 12 months";
    if (months < 24) return "$170 member, 13–24 months";
    if (months < 36) return "$300 member, 25–36 months";
    if (months < 48) return "$400 member, 37–48 months";
    return "$500 member, past 48 months";
  }
  if (!confirmed || /unconfirmed|not stated|secondary/i.test(`${feeText} ${doc.confidence ?? ""}`) || !/\$\d/.test(feeText)) {
    return "Check current fee";
  }
  const sentence = feeText.split(". ")[0] ?? "";
  return sentence.length > 120 ? "Check current fee" : sentence;
}

export function deadlineWarning(doc: RegistryDocument, months: number | null): string | null {
  if (months === null) return null;
  if (doc.id === "aqha-registration-application") {
    if (months >= 48) return "This horse is past 48 months. AQHA requires parentage verification, and this is the highest fee tier.";
    if (months >= 36) return "This horse is past 36 months. The fee steps up again at 48 months.";
    if (months >= 24) return "This horse is past 24 months. The fee steps up again at 36 months.";
    if (months >= 12) return "This horse is past 12 months. The fee steps up again at 24 months.";
    if (months >= 7) return "This foal is past 7 months and still inside the first year. The fee steps up at 12 months.";
    return "This foal is inside the first 7 months. The fee steps up at 7 months, then at 12, 24, 36 and 48 months.";
  }
  if (doc.id === "jc-foal-registration" && months >= 12) return "This horse is past one year from foaling. Late registration fees can apply. Check the current fee.";
  if (doc.id === "jc-foal-registration" && months >= 10) return "The base registration fee needs every requirement complete within one year of foaling.";
  if (doc.id === "jc-live-foal-report" && months >= 1) return "A live foal report is due within 30 days of foaling.";
  return null;
}

export function wantsPhotos(doc: RegistryDocument): boolean {
  const attachments = Array.isArray(doc.attachments) ? doc.attachments : [];
  return attachments.some((line) => /photo/i.test(line)) || /registration/i.test(doc.category);
}

export const registryFilings = {
  documents: (horseId: string) =>
    api.get<{ documents: RegistryDocument[] }>(`/api/my-horses/${horseId}/filings/documents`),
  list: (horseId: string) => api.get<{ filings: RegistryFiling[] }>(`/api/my-horses/${horseId}/filings`),
  save: (horseId: string, body: { documentId: string; draft: Record<string, string>; markingsConfirmed: boolean; photoSlots: string[] }) =>
    api.post<{ filing: RegistryFiling }>(`/api/my-horses/${horseId}/filings`, body),
  submit: (horseId: string, filingId: string) =>
    api.post<{ filing: RegistryFiling }>(`/api/my-horses/${horseId}/filings/${filingId}/submit`, {}),
  confirmation: (horseId: string, filingId: string, file: Blob, type: string) =>
    apiUpload<{ filing: RegistryFiling }>(`/api/my-horses/${horseId}/filings/${filingId}/confirmation`, file, { "Content-Type": type }),
  /**
   * Looks at one photo. A 404 means the checker is not shipped yet: the caller keeps the photo and shows nothing.
   * Any other failure is returned so the tile can say the check did not run.
   */
  checkPhoto: async (
    horseId: string,
    slot: string,
    file: Blob,
    type: string,
  ): Promise<{ issues: string[]; markings?: { description: string; status: string } | null } | { skipped: true; markings?: { description: string; status: string } | null } | { failed: true }> => {
    try {
      const angle = slot === "three-quarter" ? "three_quarter" : slot;
      const body = await apiUpload<{ ok?: boolean; issues?: unknown; skipped?: boolean; markings?: { description?: string; status?: string } | null }>(
        `/api/my-horses/${horseId}/filing-photos/check?angle=${encodeURIComponent(angle)}`,
        file,
        { "Content-Type": type || "application/octet-stream" },
      );
      const issues = Array.isArray(body?.issues) ? body.issues.filter((item): item is string => typeof item === "string" && item.length > 0) : [];
      const markings = body?.markings && typeof body.markings.description === "string"
        ? { description: body.markings.description, status: body.markings.status || "needs_owner_confirmation" }
        : null;
      if (body?.skipped) return { skipped: true as const, markings };
      if (body?.ok === false && issues.length === 0) return { issues: ["retake"], markings };
      return { issues, markings };
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 405)) return { skipped: true };
      return { failed: true };
    }
  },
};
