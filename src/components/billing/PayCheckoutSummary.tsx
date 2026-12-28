import { money } from "./billingApi";
import { CARD_FEE_DISCLOSURE, estimateCreditSurcharge, feeQuoteActive, type CardFeeOffer, type PayQuote } from "./cardFeeQuote";

export type PayMethodKind = "bank" | "card";

export function checkoutFeeCents(opts: {
  invoiceCents: number;
  offer: CardFeeOffer | null;
  quote: PayQuote | null;
  method: PayMethodKind;
}) {
  if (opts.method === "bank") return 0;
  if (opts.quote) return feeQuoteActive(opts.quote) ? opts.quote.cardFeeCents : 0;
  return estimateCreditSurcharge(opts.invoiceCents, opts.offer);
}

export function checkoutTotalCents(opts: {
  invoiceCents: number;
  offer: CardFeeOffer | null;
  quote: PayQuote | null;
  method: PayMethodKind;
}) {
  return opts.invoiceCents + checkoutFeeCents(opts);
}

/** Invoice amount, method fees, and a live order summary for customer checkout. */
export default function PayCheckoutSummary({
  invoiceCents,
  dueOn,
  offer,
  quote,
  method,
  allowBank,
  allowCard,
  quoting,
  onPick,
}: {
  invoiceCents: number;
  dueOn?: string;
  offer: CardFeeOffer | null;
  quote: PayQuote | null;
  method: PayMethodKind;
  allowBank: boolean;
  allowCard: boolean;
  quoting?: boolean;
  onPick?: (method: PayMethodKind) => void;
}) {
  const creditFee = quote && method === "card" ? (feeQuoteActive(quote) ? quote.cardFeeCents : 0) : estimateCreditSurcharge(invoiceCents, offer);
  const feeCents = checkoutFeeCents({ invoiceCents, offer, quote, method });
  const totalCents = invoiceCents + feeCents;
  const funding = quote?.funding?.toLowerCase() ?? null;
  const cardKnown = method === "card" && !!quote;
  const debitOn = cardKnown && funding !== "credit" && feeCents === 0;
  const creditOn = method === "card" && (!cardKnown || funding === "credit" || feeCents > 0);
  const blocked = (offer?.blockedStates ?? ["CT", "MA"]).join(" & ");

  return (
    <div className="bl-pay-checkout">
      <div className="bl-summary">
        <div>
          <strong>Invoice amount</strong>
          <small>{dueOn ?? ""}</small>
        </div>
        <div className="bl-summary-price">
          <strong>{money(invoiceCents)}</strong>
        </div>
      </div>
      {offer && (allowBank || allowCard) && (
        <div className="bl-method-fees" role="group" aria-label="Payment methods and fees">
          {allowBank && (
            <button type="button" className={`bl-method-fee${method === "bank" ? " is-on" : ""}`} aria-pressed={method === "bank"} onClick={() => onPick?.("bank")} disabled={!onPick}>
              <span>
                <strong>Bank / ACH</strong>
                <small>$0 fee</small>
              </span>
              <span className="bl-method-fee-total">{money(invoiceCents)} total</span>
            </button>
          )}
          {allowCard && (
            <button type="button" className={`bl-method-fee${debitOn ? " is-on" : ""}`} aria-pressed={debitOn} onClick={() => onPick?.("card")} disabled={!onPick}>
              <span>
                <strong>Debit card</strong>
                <small>$0 fee</small>
              </span>
              <span className="bl-method-fee-total">{money(invoiceCents)} total</span>
            </button>
          )}
          {allowCard && (
            <button type="button" className={`bl-method-fee${creditOn ? " is-on" : ""}`} aria-pressed={creditOn} onClick={() => onPick?.("card")} disabled={!onPick}>
              <span>
                <strong>Credit card</strong>
                <small>
                  {creditFee > 0 ? `+${money(creditFee)}` : "$0 fee"}
                  {creditFee > 0 ? ` · capped at 3% · $0 in ${blocked}` : ""}
                </small>
              </span>
              <span className="bl-method-fee-total">{money(invoiceCents + creditFee)} total</span>
            </button>
          )}
        </div>
      )}
      <div className="bl-fee-lines bl-order-summary" aria-live="polite">
        <div>
          <span>Subtotal</span>
          <span>{money(invoiceCents)}</span>
        </div>
        <div>
          <span>Processing fee</span>
          <span>{quoting ? "Checking…" : money(feeCents)}</span>
        </div>
        <div className="is-total">
          <span>Total due</span>
          <span>{money(totalCents)}</span>
        </div>
        {feeCents > 0 && <p className="bl-hint">{CARD_FEE_DISCLOSURE}</p>}
      </div>
    </div>
  );
}
