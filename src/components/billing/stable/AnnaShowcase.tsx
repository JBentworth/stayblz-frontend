import AnnaAvatar from "./AnnaAvatar";
import type { AnnaOffer } from "./stableBillingApi";

const FALLBACK: AnnaOffer = {
  monthlyCents: 4900,
  yearlyCents: 49000,
  foundingMonthlyCents: 2900,
  foundingMonths: 3,
  plusMonthlyCents: 7900,
  monthlySummary: "$49.00 per month per barn",
  yearlySummary: "$490.00 per year per barn",
  foundingSummary: "$29.00 per month for 3 months",
  plusSummary: "$79.00 per month per barn",
};

function money(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** Upgrade screen for barns that do not have Anna yet. Prices come from the API when it answers. */
export default function AnnaShowcase({
  offer,
  statusFailed = false,
  onApprove,
  onBack,
}: {
  offer?: AnnaOffer | null;
  /** True when GET /assistant failed. Fallback prices show only in that case. */
  statusFailed?: boolean;
  onApprove: () => void;
  /** Returns to Anna's chat without closing the panel. */
  onBack: () => void;
}) {
  const price = offer ?? (statusFailed ? FALLBACK : null);
  const proposed = !offer || offer.approved === false || statusFailed;
  return (
    <section className="anna-showcase" aria-labelledby="anna-showcase-h">
      <button type="button" className="btn btn-quiet anna-showcase-back" onClick={onBack}>
        Back to chat
      </button>
      <div className="anna-head">
        <AnnaAvatar size={48} />
        <div>
          <h2 id="anna-showcase-h">Meet Anna</h2>
          <p>Your barn office manager for billing, owners, and nominations.</p>
        </div>
      </div>
      <img src="/images/anna-hero.webp" alt="A barn office manager holding a phone with Anna's chat, a racehorse behind her" width={1280} height={720} />
      <p>
        Anna is built for horse barns: board, training, vet, farrier, partner shares, and nomination payments. She answers in chat, walks you through Barn Office, and never sends a bill or reminder until you tap confirm.
      </p>
      <img src="/images/anna-comparison.webp" alt="Generic accounting paperwork compared with Stayblz Barn Office and Anna" width={1280} height={720} />
      <ul>
        <li>“Who owes me money?” with each horse on the open bill</li>
        <li>“Bill owners on the 1st for board” as a standing rule you approve once</li>
        <li>Late-payment reminders and nomination payment help</li>
        <li>A setup checklist for Stripe, horses, clients, and the first invoice</li>
      </ul>
      <div className="anna-prices">
        {price ? (
          <>
            {proposed ? <p className="bl-muted">Proposed prices. The barn has not approved Anna yet.</p> : null}
            <p><strong>Anna add-on:</strong> {price.monthlySummary || `${money(price.monthlyCents)} per month per barn`} or {price.yearlySummary}</p>
            <p><strong>Founding barns:</strong> {price.foundingSummary}</p>
            <p><strong>Anna Plus:</strong> {price.plusSummary} for a purse ledger and year-end owner packets. Plus is not open yet. Horse owners can already ask Anna about their own bills from Billing when Anna is on.</p>
            <p className="bl-muted">These are suggested Stayblz prices. The barn approves the current monthly price before Anna runs.</p>
          </>
        ) : (
          <p className="bl-muted">Anna's current price will show here when Barn Office can read it. The barn still approves that price before Anna runs.</p>
        )}
      </div>
      <button type="button" className="btn btn-primary" onClick={onApprove}>
        Approve Anna for this barn
      </button>
    </section>
  );
}
