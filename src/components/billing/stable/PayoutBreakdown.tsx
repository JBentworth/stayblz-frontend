import { money } from "../billingApi";
import { breakdownLines, type FeeBreakdown } from "./payouts";

/** Readable fee split for a payment, a deposit, or the barn's payout balance. */
export default function PayoutBreakdown({
  breakdown,
  barnGets,
  barnGetsLabel,
  compact = false,
  hideInvoice = false,
}: {
  breakdown: FeeBreakdown;
  barnGets?: number;
  barnGetsLabel?: string;
  compact?: boolean;
  hideInvoice?: boolean;
}) {
  const lines = breakdownLines(breakdown, { barnGets, barnGetsLabel, hideInvoice });
  return (
    <dl className={`bl-payout-break${compact ? " is-compact" : ""}`}>
      {lines.map((line) => (
        <div key={line.key} className={line.tone === "total" ? "is-total" : undefined}>
          <dt>{line.label}</dt>
          <dd>{line.key === "card" ? `+${money(line.amount)}` : money(line.amount)}</dd>
        </div>
      ))}
    </dl>
  );
}
