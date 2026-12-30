/**
 * Barn texting add-on. Matches stayblz-backend PR #503.
 * Order turns the add-on on. Release turns it off.
 * Pool mode sends `mode: "pool"` and leaves barn-number fields null or absent.
 *
 * GET    /api/workspace/billing/sms/number/status
 * POST   /api/workspace/billing/sms/number   { accepted, termsVersion }
 * DELETE /api/workspace/billing/sms/number
 */
import { ApiError, api } from "../../../api";

export const SMS_NUMBER_STATUS_PATH = "/api/workspace/billing/sms/number/status";
export const SMS_NUMBER_PATH = "/api/workspace/billing/sms/number";

export type SmsSelfServeMissing = "payment_method" | "consent";

/** GET /sms/number/status */
export type SmsSelfServeStatus = {
  smsSelfServeNumbers: boolean;
  mode: string | null;
  hasNumber: boolean;
  from: string | null;
  status: string;
  monthlyFeeCents: number;
  priceCentsPerSegment: number;
  hasPaymentMethod: boolean;
  hasConsent: boolean;
  missing: SmsSelfServeMissing[];
  canProvision: boolean;
  canRelease: boolean;
  enforcePaywalls: boolean;
  termsVersion: string;
  priceSummary: string | null;
  billingMethodsPath: string;
};

/** POST /sms/number */
export type SmsSelfServeProvision = {
  mode: string | null;
  from: string | null;
  alreadyAssigned: boolean;
  monthlyFeeCents: number;
  status: string;
};

/** DELETE /sms/number */
export type SmsSelfServeRelease = {
  released: boolean;
  from: null;
  status: string;
};

export const SMS_SELF_SERVE_DEFAULTS = {
  monthlyFeeCents: 500,
  priceCentsPerSegment: 5,
  termsVersion: "2026-12-17",
  billingMethodsPath: "/billing/methods",
} as const;

export const SMS_TEXTING_COPY =
  "Turn on texting, $5/month plus per-text charges. Texts go out from Stayblz numbers with your barn's name, and replies come to your inbox.";

const SMS_ERROR_TEXT: Record<string, string> = {
  SMS_POOL_EXHAUSTED: "Stayblz has no free texting number for this client right now. Try again later.",
  dedicated_number: "This barn uses a dedicated Stayblz number. Contact Stayblz support to change it.",
  PAYMENT_METHOD_REQUIRED: "Add a card or bank account before turning on texting.",
  FEATURE_CONSENT_REQUIRED: "Turn on texting to agree to the texting terms.",
  owner_only: "Only the barn owner can change texting.",
  schema_pending: "Texting isn't ready yet.",
  provision_in_progress: "Texting is already being turned on. Try again in a moment.",
  order_failed: "Texting couldn't be turned on. Try again.",
  release_failed: "Texting couldn't be turned off. Try again.",
  no_number_available: "Texting can't be turned on right now. Try again later.",
  SMS_NUMBER_REQUIRED: "Turn on texting before sending a text.",
};

function headers(stableId: string) {
  return { "X-Stayblz-Stable": stableId };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function cents(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const next = Math.round(value);
  return next >= 0 && next <= 1_000_000 ? next : fallback;
}

function missingList(value: unknown): SmsSelfServeMissing[] {
  if (!Array.isArray(value)) return [];
  const next: SmsSelfServeMissing[] = [];
  for (const item of value) {
    if (item === "payment_method" || item === "consent") next.push(item);
  }
  return next;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function modeOf(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Texting is on when the add-on is active, even if the barn has no number of its own. */
export function textingIsOn(status: SmsSelfServeStatus | null | undefined): boolean {
  if (!status) return false;
  if (status.status === "active") return true;
  if (status.hasNumber) return true;
  if (status.canRelease) return true;
  return false;
}

/** Reads GET /sms/number/status. Unknown keys are dropped. Barn-number fields may be null or absent. */
export function parseSmsSelfServeStatus(raw: unknown): SmsSelfServeStatus {
  const body = asRecord(raw);
  const from = textOrNull(body.from);
  const hasNumber = body.hasNumber === true;
  const status = typeof body.status === "string" ? body.status : hasNumber ? "active" : "none";
  return {
    smsSelfServeNumbers: body.smsSelfServeNumbers === true,
    mode: modeOf(body.mode),
    hasNumber,
    from,
    status,
    monthlyFeeCents: cents(body.monthlyFeeCents, SMS_SELF_SERVE_DEFAULTS.monthlyFeeCents),
    priceCentsPerSegment: cents(body.priceCentsPerSegment, SMS_SELF_SERVE_DEFAULTS.priceCentsPerSegment),
    hasPaymentMethod: body.hasPaymentMethod === true,
    hasConsent: body.hasConsent === true,
    missing: missingList(body.missing),
    canProvision: body.canProvision === true,
    canRelease: body.canRelease === true,
    enforcePaywalls: body.enforcePaywalls === true,
    termsVersion: typeof body.termsVersion === "string" && body.termsVersion ? body.termsVersion : SMS_SELF_SERVE_DEFAULTS.termsVersion,
    priceSummary: typeof body.priceSummary === "string" ? body.priceSummary : null,
    billingMethodsPath:
      typeof body.billingMethodsPath === "string" && body.billingMethodsPath.startsWith("/")
        ? body.billingMethodsPath
        : SMS_SELF_SERVE_DEFAULTS.billingMethodsPath,
  };
}

export function parseSmsSelfServeProvision(raw: unknown): SmsSelfServeProvision {
  const body = asRecord(raw);
  return {
    mode: modeOf(body.mode),
    from: textOrNull(body.from),
    alreadyAssigned: body.alreadyAssigned === true,
    monthlyFeeCents: cents(body.monthlyFeeCents, SMS_SELF_SERVE_DEFAULTS.monthlyFeeCents),
    status: typeof body.status === "string" ? body.status : "active",
  };
}

export function parseSmsSelfServeRelease(raw: unknown): SmsSelfServeRelease {
  const body = asRecord(raw);
  return {
    released: body.released === true,
    from: null,
    status: typeof body.status === "string" ? body.status : "none",
  };
}

export function smsSelfServeApi(stableId: string) {
  const head = headers(stableId);
  const status = async (signal?: AbortSignal) =>
    parseSmsSelfServeStatus(await api.get<unknown>(SMS_NUMBER_STATUS_PATH, { headers: head, signal }));
  return {
    status,
    provision: async (body: { accepted: true; termsVersion: string }) => {
      parseSmsSelfServeProvision(await api.post<unknown>(SMS_NUMBER_PATH, body, { headers: head }));
      return status();
    },
    turnOff: async () => {
      parseSmsSelfServeRelease(await api.delete<unknown>(SMS_NUMBER_PATH, { headers: head }));
      return status();
    },
  };
}

function looksLikeCode(value: string): boolean {
  return /^[A-Z][A-Z0-9_]{2,}$/.test(value) || /^[a-z][a-z0-9_]{2,}$/.test(value);
}

/** Friendly words for a texting error. Never returns a raw code. */
export function friendlySmsError(reason: unknown, fallback: string): string {
  if (reason instanceof ApiError) {
    const mapped = reason.code ? SMS_ERROR_TEXT[reason.code] : undefined;
    if (mapped) return mapped;
    const message = reason.message.trim();
    if (message && !looksLikeCode(message)) return message;
    return fallback;
  }
  if (reason instanceof Error) {
    const message = reason.message.trim();
    if (message && !looksLikeCode(message)) return message;
  }
  return fallback;
}

export function monthlyFeeLabel(centsValue: number): string {
  return (centsValue / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function perTextLabel(centsValue: number): string {
  if (centsValue < 100) return `${centsValue} cent${centsValue === 1 ? "" : "s"}`;
  return monthlyFeeLabel(centsValue);
}

export function billingMethodsReturnHref(path: string, returnTo: string) {
  const safe = returnTo.startsWith("/") && !returnTo.startsWith("//") && !returnTo.includes("://") ? returnTo : "/workspace/billing";
  const params = new URLSearchParams({ returnTo: safe, feature: "sms" });
  return `${path}?${params.toString()}`;
}
