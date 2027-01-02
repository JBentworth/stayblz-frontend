import { billingHref } from "./parse";

type AccessError = {
  status?: number;
  code?: string;
  details?: Record<string, unknown>;
};

function errorCode(error: AccessError): string {
  const detailsCode = error.details && typeof error.details.code === "string" ? error.details.code : "";
  return String(error.code ?? detailsCode ?? "").toUpperCase();
}

export function consentRequired(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const row = error as AccessError;
  if (row.status !== 402) return false;
  const code = errorCode(row);
  return code === "CONSENT_REQUIRED" || code === "FEATURE_CONSENT_REQUIRED" || code === "CLAIM_GAME_CONSENT_REQUIRED";
}

export function paymentRequired(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const row = error as AccessError;
  if (row.status !== 402) return null;
  if (consentRequired(error)) return null;
  const code = errorCode(row);
  if (code !== "PAYMENT_METHOD_REQUIRED") return null;
  const ret = typeof row.details?.returnTo === "string" ? row.details.returnTo : "";
  return billingHref(ret);
}

export function subscriptionRequired(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const row = error as AccessError;
  if (row.status !== 402) return false;
  if (consentRequired(error)) return false;
  return errorCode(row) === "SUBSCRIPTION_REQUIRED";
}

/** Free-mode 402s must not strand an active Claim Game user on Retry. */
export function claimAccessBlocked(error: unknown): "consent" | "payment" | "subscription" | null {
  if (consentRequired(error)) return "consent";
  if (paymentRequired(error)) return "payment";
  if (subscriptionRequired(error)) return "subscription";
  return null;
}
