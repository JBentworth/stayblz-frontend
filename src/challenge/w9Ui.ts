export const W9_TAX_CLASSIFICATIONS = [
  "individual",
  "c_corporation",
  "s_corporation",
  "partnership",
  "trust_estate",
  "llc",
  "other",
] as const;
export type W9TaxClassification = (typeof W9_TAX_CLASSIFICATIONS)[number];

export const W9_LLC_TAX_CLASSES = ["C", "S", "P"] as const;
export type W9LlcTaxClass = (typeof W9_LLC_TAX_CLASSES)[number];

export const W9_TIN_TYPES = ["ssn", "ein"] as const;
export type W9TinType = (typeof W9_TIN_TYPES)[number];

export const W9_STATUSES = ["not_started", "pending_review", "verified", "rejected"] as const;
export type W9Status = (typeof W9_STATUSES)[number];

export const W9_TAX_CLASSIFICATION_LABELS: Record<W9TaxClassification, string> = {
  individual: "Individual / sole proprietor",
  c_corporation: "C corporation",
  s_corporation: "S corporation",
  partnership: "Partnership",
  trust_estate: "Trust / estate",
  llc: "LLC",
  other: "Other",
};

export const W9_LLC_TAX_CLASS_LABELS: Record<W9LlcTaxClass, string> = {
  C: "C corporation",
  S: "S corporation",
  P: "Partnership",
};

export function isW9TaxClassification(value: string | null | undefined): value is W9TaxClassification {
  return !!value && (W9_TAX_CLASSIFICATIONS as readonly string[]).includes(value);
}

export function isW9LlcTaxClass(value: string | null | undefined): value is W9LlcTaxClass {
  return value === "C" || value === "S" || value === "P";
}

export function isW9TinType(value: string | null | undefined): value is W9TinType {
  return value === "ssn" || value === "ein";
}

export function isW9Status(value: string | null | undefined): value is W9Status {
  return !!value && (W9_STATUSES as readonly string[]).includes(value);
}

export function normalizeW9Status(value: string | null | undefined): W9Status {
  const raw = String(value ?? "").trim().toLowerCase();
  if (raw === "verified" || raw === "complete") return "verified";
  if (raw === "rejected") return "rejected";
  if (raw === "pending_review" || raw === "submitted" || raw === "pending") return "pending_review";
  return "not_started";
}

export function w9OnFile(status: string | null | undefined): boolean {
  return normalizeW9Status(status) === "verified";
}

export function w9HoldRequired(status: string | null | undefined): boolean {
  return !w9OnFile(status);
}

export function w9Pill(status: string | null | undefined): { text: string; tone: "ok" | "warn" | "bad" } {
  const next = normalizeW9Status(status);
  if (next === "verified") return { text: "W-9 on file", tone: "ok" };
  if (next === "rejected") return { text: "W-9 rejected", tone: "bad" };
  return { text: "Held · W-9 required", tone: "warn" };
}

export function tinLast4Error(value: string): string {
  if (!/^\d{4}$/.test(value.trim())) return "Enter only the last 4 digits of the SSN or EIN.";
  return "";
}

export type W9FormDraft = {
  legalName: string;
  businessName: string;
  taxClassification: W9TaxClassification | "";
  llcTaxClass: W9LlcTaxClass | "";
  addressLine1: string;
  city: string;
  state: string;
  postalCode: string;
  tinType: W9TinType | "";
  tinLast4: string;
};

export function w9FormError(draft: W9FormDraft): string {
  if (draft.legalName.trim().length < 2) return "Enter the legal name shown on the W-9.";
  if (!isW9TaxClassification(draft.taxClassification)) return "Choose a tax classification.";
  if (draft.taxClassification === "llc" && !isW9LlcTaxClass(draft.llcTaxClass)) {
    return "Choose the LLC tax classification (C, S, or P).";
  }
  if (!draft.addressLine1.trim()) return "Enter the address line.";
  if (!draft.city.trim()) return "Enter the city.";
  if (!/^[A-Za-z]{2}$/.test(draft.state.trim())) return "Enter a two-letter state code.";
  if (!/^\d{5}(?:-\d{4})?$/.test(draft.postalCode.trim())) return "Enter a 5-digit ZIP code.";
  if (!isW9TinType(draft.tinType)) return "Choose SSN or EIN.";
  return tinLast4Error(draft.tinLast4);
}
