import { dateText, money } from "./billingApi";

export interface ProfileConsent {
  id?: string;
  kind?: string;
  type?: string;
  featureKey?: string;
  mandateType?: string;
  title?: string;
  barn?: string;
  stableName?: string;
  amountCents?: number | null;
  priceSummary?: string;
  termsVersion?: string;
  mandateVersion?: string;
  acceptedAt?: string | null;
  createdAt?: string | null;
  status?: string;
  revoked?: boolean;
  revokedAt?: string | null;
}

const ISO_DAY = /\b(\d{4}-\d{2}-\d{2})\b/g;
const CENTS_PHRASE = /\b(\d+)\s+cents?\b/gi;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)+$/i;

function barnLabel(row: ProfileConsent) {
  return row.stableName || row.barn || "Stayblz";
}

/** Turn stored consent copy into dollars and one date style. */
export function friendlyConsentText(text: string) {
  return text
    .replace(CENTS_PHRASE, (_, raw: string) => money(Number(raw)))
    .replace(ISO_DAY, (iso) => dateText(iso) || iso);
}

function amountLabel(row: ProfileConsent) {
  if (typeof row.priceSummary === "string" && row.priceSummary) return friendlyConsentText(row.priceSummary);
  if (typeof row.amountCents === "number") return money(row.amountCents);
  return "—";
}

function termsLabel(row: ProfileConsent) {
  const raw = row.termsVersion || row.mandateVersion || "";
  if (!raw || SLUG.test(raw)) return "";
  return friendlyConsentText(raw);
}

function statusLabel(row: ProfileConsent) {
  if (row.revoked === true || row.revokedAt || row.status === "revoked") return "Revoked";
  if (row.status) return row.status;
  return "Saved";
}

function whenLabel(row: ProfileConsent) {
  return dateText(row.acceptedAt || row.createdAt || null) || "—";
}

export function consentDetailLine(row: ProfileConsent) {
  return [barnLabel(row), amountLabel(row), termsLabel(row), whenLabel(row), statusLabel(row)].filter(Boolean).join(" · ");
}
