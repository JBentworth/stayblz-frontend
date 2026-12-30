/**
 * Barn self-serve texting numbers. Matches stayblz-backend PR #503.
 *
 * GET    /api/workspace/billing/sms/number/status
 * POST   /api/workspace/billing/sms/number   { areaCode?, accepted, termsVersion }
 * DELETE /api/workspace/billing/sms/number
 */
import { api } from "../../../api";

export const SMS_NUMBER_STATUS_PATH = "/api/workspace/billing/sms/number/status";
export const SMS_NUMBER_PATH = "/api/workspace/billing/sms/number";

export type SmsSelfServeMissing = "payment_method" | "consent";

/** GET /sms/number/status */
export type SmsSelfServeStatus = {
  smsSelfServeNumbers: boolean;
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
  from: string;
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

export const SMS_SELF_SERVE_CONSENT =
  "I agree that this barn will send invoice texts from its own Stayblz number. Message frequency varies. Message and data rates may apply. Clients can reply STOP to opt out or HELP for help.";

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

/** Reads GET /sms/number/status. Unknown keys are dropped. */
export function parseSmsSelfServeStatus(raw: unknown): SmsSelfServeStatus {
  const body = asRecord(raw);
  const from = textOrNull(body.from);
  const hasNumber = body.hasNumber === true;
  return {
    smsSelfServeNumbers: body.smsSelfServeNumbers === true,
    hasNumber,
    from: hasNumber ? from : null,
    status: typeof body.status === "string" ? body.status : hasNumber ? "active" : "none",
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
    from: textOrNull(body.from) ?? "",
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
    provision: async (body: { areaCode?: string; accepted: true; termsVersion: string }) => {
      parseSmsSelfServeProvision(await api.post<unknown>(SMS_NUMBER_PATH, body, { headers: head }));
      return status();
    },
    turnOff: async () => {
      parseSmsSelfServeRelease(await api.delete<unknown>(SMS_NUMBER_PATH, { headers: head }));
      return status();
    },
  };
}

export function cleanAreaCode(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  return /^[2-9][0-9]{2}$/.test(digits) ? digits : null;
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
