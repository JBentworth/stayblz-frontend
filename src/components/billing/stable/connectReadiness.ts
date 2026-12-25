import type { ProcessorConfig } from "../processor/processor";
import type { Merchant } from "./stableBillingApi";

export type ConnectReadinessKind = "ready" | "pending" | "not_connected";

export interface ConnectReadiness {
  kind: ConnectReadinessKind;
  badge: string;
  title: string;
  detail: string;
  action: string | null;
  requirements: string[];
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
}

const CARD_TITLE = "Stripe Connect & Payout Readiness";

function processorName(processor?: Pick<ProcessorConfig, "provider" | "label"> | null) {
  if (processor?.provider === "stripe") return "Stripe";
  return processor?.label?.trim() || "the payment processor";
}

function requirementList(merchant: Merchant | null | undefined) {
  return (merchant?.requirements ?? []).map((row) => row.trim()).filter(Boolean).slice(0, 20);
}

/** Honest Connect / payout readiness from the barn's saved merchant row. Explicit payouts_enabled false is never treated as ready. */
export function connectReadiness(
  merchant: Merchant | null | undefined,
  options: { needsNewSetup?: boolean; processor?: Pick<ProcessorConfig, "provider" | "label"> | null } = {},
): ConnectReadiness {
  const name = processorName(options.processor);
  const requirements = requirementList(merchant);
  if (!merchant) {
    return {
      kind: "not_connected",
      badge: "Not connected",
      title: CARD_TITLE,
      detail: `${name} isn't connected for this barn yet. Clients can still be billed, but card payments and bank payouts stay off until the owner connects ${name}.`,
      action: name === "Stripe" ? "Connect Stripe" : "Set up payments",
      requirements: [],
      chargesEnabled: false,
      payoutsEnabled: false,
    };
  }

  // Live overview/setup send these booleans. Older payloads that omit them stay compatible unless the field is explicitly false.
  const chargesEnabled = merchant.charges_enabled !== false;
  const payoutsEnabled = merchant.payouts_enabled !== false;
  const ready = !options.needsNewSetup && merchant.status === "active" && chargesEnabled && payoutsEnabled;
  if (ready) {
    const bank = merchant.payout?.last4 ? ` Payouts go to ${merchant.payout.bankName ?? "the connected bank"} •••• ${merchant.payout.last4}.` : "";
    return {
      kind: "ready",
      badge: "Connected & payouts enabled",
      title: CARD_TITLE,
      detail: `${name} is connected for this barn. Card and bank payments are on, and payouts to the barn bank are enabled.${bank}`,
      action: null,
      requirements: [],
      chargesEnabled: true,
      payoutsEnabled: true,
    };
  }

  const pendingBits: string[] = [];
  if (options.needsNewSetup) pendingBits.push(`${name} needs this barn to finish setup again after the processor or mode changed.`);
  else if (merchant.status === "restricted") pendingBits.push(`${name} paused card payments or payouts for this barn.`);
  else if (merchant.status === "pending") pendingBits.push(`${name} is still verifying this barn, or onboarding isn't finished.`);
  if (!chargesEnabled) pendingBits.push("Card and bank invoice payments aren't switched on yet.");
  if (!payoutsEnabled) pendingBits.push("Payouts to the barn bank aren't enabled yet.");
  if (!pendingBits.length) pendingBits.push(`${name} still needs the owner to finish setup before this barn can take payments and pay out.`);

  return {
    kind: "pending",
    badge: "Setup incomplete or pending verification",
    title: CARD_TITLE,
    detail: pendingBits.join(" "),
    action: name === "Stripe" ? "Finish onboarding" : `Finish setup with ${name}`,
    requirements,
    chargesEnabled,
    payoutsEnabled,
  };
}

export function payoutsReady(merchant: Merchant | null | undefined, needsNewSetup = false) {
  return connectReadiness(merchant, { needsNewSetup }).kind === "ready";
}
