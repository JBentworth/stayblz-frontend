/** Directory "under work" copy. Billing wording follows the server's processor mode. */

const BASE =
  "Stayblz Stallions is new and still growing. Offspring figures only cover races in Great Britain, Ireland, France and Hong Kong until US results arrive";

export type StallionBillingMode = {
  /** The server reported the processor. A missing or failed answer stays unknown. */
  known: boolean;
  live: boolean;
  provider: string;
  label: string;
};

/**
 * Test-mode wording only when the backend explicitly reports test billing.
 * Live Stripe (or another live processor) gets production billing copy.
 * Unknown mode leaves featuring billing unmentioned so a live site never claims test mode.
 */
export function stallionsUnderWorkText(mode: StallionBillingMode): string {
  if (!mode.known) return `${BASE}.`;
  if (!mode.live) return `${BASE}, and featuring a stallion runs on Stayblz Billing's test mode (no real money).`;
  const billed = mode.provider === "stripe" ? "live Stripe" : mode.label.trim() || "Stayblz Billing";
  return `${BASE}. Featuring a stallion is charged through Stayblz Billing with ${billed}.`;
}
