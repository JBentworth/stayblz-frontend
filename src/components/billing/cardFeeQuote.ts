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
}

export const CARD_FEE_DISCLOSURE =
  "Credit cards pay a card processing fee. Debit cards, prepaid cards, and bank payments do not. Confirm the total before you pay.";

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
