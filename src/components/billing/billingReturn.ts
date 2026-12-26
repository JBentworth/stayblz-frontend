function pathOnly(value: string) {
  return value.split(/[?#]/)[0] ?? value;
}

function isBillingMethodsPath(value: string) {
  const path = pathOnly(value);
  return path === "/billing/methods" || path === "/billing/methods/";
}

/** Same-origin app path, or null when the value is missing or unsafe. */
export function safeReturnTo(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("://") || value.includes("\\")) return null;
  return value;
}

/**
 * The page that asked for a card, never `/billing/methods` itself.
 * Nested `returnTo=/billing/methods?returnTo=…` values unwrap to the original route.
 */
export function originReturnTo(value: string | null) {
  let current = safeReturnTo(value);
  const seen = new Set<string>();
  while (current) {
    if (seen.has(current) || seen.size > 20) return null;
    seen.add(current);
    if (!isBillingMethodsPath(current)) return current;
    const query = current.includes("?") ? current.slice(current.indexOf("?") + 1) : "";
    current = safeReturnTo(new URLSearchParams(query).get("returnTo"));
  }
  return null;
}

/** Label for the methods-page back link. Sale catalog keeps the older sale wording. */
export function billingReturnLabel(returnTo: string | null) {
  const origin = originReturnTo(returnTo);
  if (!origin) return "Back";
  if (origin.startsWith("/workspace")) return "Back to Barn Office";
  if (origin.startsWith("/auction") || origin.startsWith("/sale-catalog") || origin.startsWith("/catalog")) return "Back to your sale";
  return "Back";
}

/** Billing methods URL that returns to the page that asked for a card or bank account. */
export function billingMethodsHref(returnTo: string, featureKey?: string, options?: { add?: boolean }) {
  const safe = originReturnTo(returnTo) ?? "/billing";
  const params = new URLSearchParams({ returnTo: safe });
  if (featureKey) params.set("feature", featureKey);
  if (options?.add) params.set("add", "1");
  return `/billing/methods?${params.toString()}`;
}

export function billingMethodsFallback(here: string) {
  return originReturnTo(here) ?? (isBillingMethodsPath(here) ? "/billing" : here);
}
