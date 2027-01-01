import { api, ApiError } from "../../api";

/** Quote from a pay, invoice, or keyed-card fee endpoint. A missing quote, collecting false, or cardFeeCents 0 leaves payment as it was. */
export interface PayQuote {
  label?: string;
  invoiceCents: number;
  cardFeeCents: number;
  totalCents: number;
  collecting?: boolean;
  feeTermsVersion?: string;
  termsVersion?: string;
  funding?: string | null;
  surchargeApplied?: boolean;
}

/** Rate card from GET /api/pay/:token. Used to show the credit-card fee before the card is quoted. */
export interface CardFeeOffer {
  label?: string;
  percentBps: number;
  fixedCents: number;
  maxBps: number;
  blockedStates: string[];
  creditCardsOnly?: boolean;
}

export const CARD_FEE_DISCLOSURE =
  "Credit cards include a processing fee. Debit cards and bank payments do not.";

export function parseCardFeeOffer(raw: unknown): CardFeeOffer | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const percentBps = typeof row.percentBps === "number" ? row.percentBps : 290;
  const fixedCents = typeof row.fixedCents === "number" ? row.fixedCents : 30;
  const maxBps = typeof row.maxBps === "number" ? row.maxBps : 300;
  const blockedStates = Array.isArray(row.blockedStates) ? row.blockedStates.filter((s): s is string => typeof s === "string") : ["CT", "MA"];
  return {
    label: typeof row.label === "string" ? row.label : "Card processing fee",
    percentBps,
    fixedCents,
    maxBps,
    blockedStates,
    creditCardsOnly: row.creditCardsOnly !== false,
  };
}

/** Same gross-up and 3% cap as the barn card surcharge. */
export function estimateCreditSurcharge(invoiceCents: number, offer: CardFeeOffer | null): number {
  if (!offer || !Number.isInteger(invoiceCents) || invoiceCents <= 0) return 0;
  const cap = Math.round((invoiceCents * offer.maxBps) / 10_000);
  let fee = 0;
  for (let i = 0; i < 12; i++) {
    const stripe = Math.round(((invoiceCents + fee) * offer.percentBps) / 10_000) + offer.fixedCents;
    const next = Math.min(cap, stripe);
    if (next === fee) break;
    fee = next;
  }
  return Math.max(0, fee);
}

export function quotedChargeCents(quote: PayQuote | null, invoiceCents: number) {
  if (feeQuoteActive(quote) && quote) return quote.totalCents;
  if (quote && typeof quote.invoiceCents === "number") return quote.invoiceCents;
  return invoiceCents;
}

/** True when the live quote is not higher than the total already on the Pay button. */
export function canChargeQuotedTotal(displayedTotal: number, quote: PayQuote | null, invoiceCents: number) {
  return quotedChargeCents(quote, invoiceCents) <= displayedTotal;
}

export const feeQuoteActive = (quote: PayQuote | null) =>
  !!quote && quote.collecting !== false && quote.cardFeeCents > 0 && quote.totalCents > quote.invoiceCents;

export function feeTermsVersionOf(quote: PayQuote | null | undefined) {
  if (!quote) return "card-surcharge";
  if (typeof quote.feeTermsVersion === "string" && quote.feeTermsVersion) return quote.feeTermsVersion;
  if (typeof quote.termsVersion === "string" && quote.termsVersion) return quote.termsVersion;
  return "card-surcharge";
}

/** Payer acceptance fields. Sent only when a fee quote was shown. */
export function feeAcceptance(quote: PayQuote | null) {
  if (!feeQuoteActive(quote) || !quote) return {};
  return {
    acceptedTotalCents: quote.totalCents,
    acceptedSurchargeCents: quote.cardFeeCents,
    feeTermsVersion: feeTermsVersionOf(quote),
  };
}

/** Ask the server for this card's fee. A missing route leaves payment as it was. */
export async function requestPayQuote(path: string, body: Record<string, unknown>): Promise<PayQuote | null> {
  try {
    const quote = await api.post<PayQuote>(path, body);
    if (!quote || typeof quote.invoiceCents !== "number" || typeof quote.totalCents !== "number") return null;
    return {
      ...quote,
      cardFeeCents: typeof quote.cardFeeCents === "number" ? quote.cardFeeCents : 0,
    };
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.code === "route_not_found")) return null;
    throw error;
  }
}
