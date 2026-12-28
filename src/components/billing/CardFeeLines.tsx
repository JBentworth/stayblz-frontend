import { money } from "./billingApi";
import { CARD_FEE_DISCLOSURE, feeQuoteActive, type PayQuote } from "./cardFeeQuote";

/** Invoice / card processing fee / total, shown before the payer confirms. */
export default function CardFeeLines({ quote }: { quote: PayQuote | null }) {
  if (!feeQuoteActive(quote) || !quote) return null;
  return (
    <div className="bl-fee-lines" aria-live="polite">
      <div>
        <span>Invoice</span>
        <span>{money(quote.invoiceCents)}</span>
      </div>
      <div>
        <span>Card processing fee</span>
        <span>{money(quote.cardFeeCents)}</span>
      </div>
      <div className="is-total">
        <span>Total</span>
        <span>{money(quote.totalCents)}</span>
      </div>
      <p className="bl-hint">{CARD_FEE_DISCLOSURE}</p>
    </div>
  );
}
