export const W9_TAX_CLASSIFICATIONS = [
  "individual",
  "c_corp",
  "s_corp",
  "partnership",
  "trust_estate",
  "llc",
  "other",
] as const;
export type W9TaxClassification = (typeof W9_TAX_CLASSIFICATIONS)[number];

export const W9_LLC_TAX_CLASSES = ["c_corp", "s_corp", "partnership"] as const;
export type W9LlcTaxClass = (typeof W9_LLC_TAX_CLASSES)[number];

export const W9_TIN_TYPES = ["ssn", "ein"] as const;
export type W9TinType = (typeof W9_TIN_TYPES)[number];

export const W9_STATUSES = ["not_started", "pending_review", "verified", "rejected"] as const;
export type W9Status = (typeof W9_STATUSES)[number];

export const W9_LEGAL_NAME_MAX = 255;
export const W9_BUSINESS_NAME_MAX = 255;
export const W9_ADDRESS_MAX = 255;
export const W9_CITY_MAX = 128;

export const W9_TAX_CLASSIFICATION_LABELS: Record<W9TaxClassification, string> = {
  individual: "Individual / sole proprietor",
  c_corp: "C corporation",
  s_corp: "S corporation",
  partnership: "Partnership",
  trust_estate: "Trust / estate",
  llc: "LLC",
  other: "Other",
};

export const W9_LLC_TAX_CLASS_LABELS: Record<W9LlcTaxClass, string> = {
  c_corp: "C corporation",
  s_corp: "S corporation",
  partnership: "Partnership",
};

export const W9_LLC_TAX_CLASS_LETTERS: Record<W9LlcTaxClass, string> = {
  c_corp: "C",
  s_corp: "S",
  partnership: "P",
};

const TAX_CLASSIFICATION_ALIASES: Record<string, W9TaxClassification> = {
  individual: "individual",
  c_corp: "c_corp",
  c_corporation: "c_corp",
  s_corp: "s_corp",
  s_corporation: "s_corp",
  partnership: "partnership",
  trust_estate: "trust_estate",
  llc: "llc",
  other: "other",
};

const LLC_TAX_CLASS_ALIASES: Record<string, W9LlcTaxClass> = {
  c_corp: "c_corp",
  c_corporation: "c_corp",
  c: "c_corp",
  s_corp: "s_corp",
  s_corporation: "s_corp",
  s: "s_corp",
  partnership: "partnership",
  p: "partnership",
};

export function normalizeW9TaxClassification(value: string | null | undefined): W9TaxClassification | "" {
  const raw = String(value ?? "").trim().toLowerCase();
  return TAX_CLASSIFICATION_ALIASES[raw] ?? "";
}

export function normalizeW9LlcTaxClass(value: string | null | undefined): W9LlcTaxClass | "" {
  const raw = String(value ?? "").trim().toLowerCase();
  return LLC_TAX_CLASS_ALIASES[raw] ?? "";
}

export function isW9TaxClassification(value: string | null | undefined): value is W9TaxClassification {
  return !!normalizeW9TaxClassification(value);
}

export function isW9LlcTaxClass(value: string | null | undefined): value is W9LlcTaxClass {
  return !!normalizeW9LlcTaxClass(value);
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

export function tinDigits(value: string): string {
  return String(value ?? "").replace(/\D/g, "");
}

/** Keep the last four TIN digits from a typed value or a full SSN/EIN paste. */
export function tinLast4FromInput(value: string): string {
  return tinDigits(value).slice(-4);
}

export function maskTinLast4(last4: string, tinType: W9TinType | "" = "ssn"): string {
  const digits = tinLast4FromInput(last4);
  if (digits.length < 4) return digits;
  if (tinType === "ein") return `**-***${digits}`;
  return `***-**-${digits}`;
}

export function tinLast4Error(value: string): string {
  if (!/^\d{4}$/.test(tinLast4FromInput(value)) || tinDigits(value).length !== 4) {
    return "Enter only the last 4 digits of the SSN or EIN.";
  }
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

export function w9FormErrors(draft: W9FormDraft): string[] {
  const errors: string[] = [];
  const legalName = draft.legalName.trim();
  const businessName = draft.businessName.trim();
  const addressLine1 = draft.addressLine1.trim();
  const city = draft.city.trim();
  if (legalName.length < 2) errors.push("Enter the legal name shown on the W-9.");
  else if (legalName.length > W9_LEGAL_NAME_MAX) errors.push("Legal name must be 255 characters or fewer.");
  if (businessName.length > W9_BUSINESS_NAME_MAX) errors.push("Business name must be 255 characters or fewer.");
  if (!normalizeW9TaxClassification(draft.taxClassification)) errors.push("Choose a tax classification.");
  if (normalizeW9TaxClassification(draft.taxClassification) === "llc" && !normalizeW9LlcTaxClass(draft.llcTaxClass)) {
    errors.push("Choose the LLC tax classification (C, S, or P).");
  }
  if (!addressLine1) errors.push("Enter the address line.");
  else if (addressLine1.length > W9_ADDRESS_MAX) errors.push("Address must be 255 characters or fewer.");
  if (!city) errors.push("Enter the city.");
  else if (city.length > W9_CITY_MAX) errors.push("City must be 128 characters or fewer.");
  if (!/^[A-Za-z]{2}$/.test(draft.state.trim())) errors.push("Enter a two-letter state code.");
  if (!/^\d{5}(?:-\d{4})?$/.test(draft.postalCode.trim())) errors.push("Enter a 5-digit ZIP code.");
  if (!isW9TinType(draft.tinType)) errors.push("Choose SSN or EIN.");
  const tinError = tinLast4Error(draft.tinLast4);
  if (tinError) errors.push(tinError);
  return errors;
}

export function w9FormError(draft: W9FormDraft): string {
  return w9FormErrors(draft)[0] ?? "";
}

export function w9FormErrorText(errors: string[]): string {
  return errors.join(" ");
}

export function toBackendW9Submit<T extends {
  taxClassification: string;
  llcTaxClass?: string;
}>(body: T): T & { taxClassification: W9TaxClassification; llcTaxClass?: W9LlcTaxClass } {
  const taxClassification = normalizeW9TaxClassification(body.taxClassification);
  const llcTaxClass = taxClassification === "llc" ? normalizeW9LlcTaxClass(body.llcTaxClass) : "";
  return {
    ...body,
    taxClassification: (taxClassification || body.taxClassification) as W9TaxClassification,
    ...(llcTaxClass ? { llcTaxClass } : { llcTaxClass: undefined }),
  };
}

export function w9SignatureIsFresh(options: {
  signatureId?: string | null;
  signedAt?: string | null;
  rejectedSignatureId?: string | null;
  rejectedAt?: string | null;
}): boolean {
  const signatureId = String(options.signatureId ?? "").trim();
  if (!signatureId) return false;
  if (options.rejectedSignatureId && signatureId === options.rejectedSignatureId) return false;
  const signedAt = Date.parse(String(options.signedAt ?? ""));
  const rejectedAt = Date.parse(String(options.rejectedAt ?? ""));
  if (Number.isFinite(rejectedAt) && Number.isFinite(signedAt) && signedAt <= rejectedAt) return false;
  return true;
}
