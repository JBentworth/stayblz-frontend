import { lazy, type ForwardRefExoticComponent, type RefAttributes } from "react";
import type { ProcessorConfig } from "./processor";

/**
 * WHERE A REAL PROCESSOR'S BROWSER PART PLUGS IN (guide: stayblz-backend/docs/billing-processor-handoff.md).
 *
 * Card numbers never touch Stayblz: the processor's own hosted fields (e.g. Stripe's Payment Element, in its iframe)
 * collect them and give back a token (e.g. a PaymentMethod id). Stayblz only ever sends that token to its API.
 *
 * To connect a processor, add ONE entry to each map below, keyed by the server's processor name
 * (BILLING_PROVIDER, e.g. "stripe"):
 *   HOSTED_FIELDS.stripe  = a forwardRef component that draws the processor's fields and implements `collect`.
 *   HOSTED_ACTIONS.stripe = finish the payer's bank check (3-D Secure) with the client secret the API returned
 *                           (Stripe: stripe.handleNextAction({ clientSecret })).
 * Also add the processor's script/frame hosts to the CSP in vercel.json (script-src, frame-src, connect-src) and to
 * tests/security-headers.spec.ts. Never put a secret key in a VITE_* variable: the publishable key comes from the
 * server (ProcessorConfig.publishableKey).
 *
 * The Stayblz test processor uses TestCardFields.tsx and a plain confirm dialog instead (see CardFields.tsx and
 * bankCheck.ts).
 */

/** What a card/bank form gives Stayblz's API. Only tokens: never numbers. */
export type CardPayload =
  | { type: "card"; token: string; holderName: string; expMonth?: number; expYear?: number }
  | { type: "bank"; token: string; holderName: string };

export type CollectResult = { payload: CardPayload; error?: undefined; field?: undefined } | { payload?: undefined; error: string; field?: string };

export interface CollectContext {
  /** "save" = the token will be saved to the account (POST /api/billing/methods), "pay" = used once (pay link, phone). */
  purpose: "save" | "pay";
  /** Saving only: asks the API for the processor's setup secret (POST /api/billing/methods/setup). */
  startSetup?: (type: "card" | "bank") => Promise<{ clientSecret: string | null }>;
}

/** What every card/bank form (test or hosted) offers its dialog through a ref. */
export interface FieldsHandle {
  /** Checks what was typed and returns a token, or plain words about what to fix. Never throws for bad input. */
  collect(context: CollectContext): Promise<CollectResult>;
}

export interface HostedFieldsProps {
  config: ProcessorConfig;
  /** What the form is for, known before it's drawn: a card used once must not ask to be kept for future charges. */
  purpose: CollectContext["purpose"];
  allowCard: boolean;
  allowBank: boolean;
  disabled: boolean;
  /** Which field to mark as wrong after a failed collect (if the processor reports one). */
  errorField?: string;
  /** Hosted card fields call this when Stripe says the card is complete, so checkout can quote the fee before Pay. */
  onCardComplete?: () => void;
}

const StripeFields = lazy(() => import("./StripeFields")) as unknown as ForwardRefExoticComponent<
  HostedFieldsProps & RefAttributes<FieldsHandle>
>;

export const HOSTED_FIELDS: Record<string, ForwardRefExoticComponent<HostedFieldsProps & RefAttributes<FieldsHandle>>> = {
  stripe: StripeFields,
};

export const HOSTED_ACTIONS: Record<string, (config: ProcessorConfig, clientSecret: string) => Promise<void>> = {
  stripe: async (config, clientSecret) => {
    const { finishStripeCheck } = await import("./StripeFields");
    await finishStripeCheck(config, clientSecret);
  },
};
