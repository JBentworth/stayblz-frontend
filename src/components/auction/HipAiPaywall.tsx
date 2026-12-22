import StayblzBriefLoader from "../../ai/StayblzBriefLoader";

export type HipAiOffer = {
  paywall: boolean;
  unlocked: boolean;
  freeAvailable: boolean;
  freeLeft: number;
  freeLimit: number;
  verified: boolean;
  priceCents: number;
  packPriceCents: number;
  packHips: number;
  salePassCents: number;
  salePass: boolean;
  monthPass?: boolean;
  monthPassCents?: number;
  savedCard?: { brand: string; last4: string; wallet: string } | null;
  cardPrompt?: "after_third" | "near_end" | null;
  hipCredits?: number;
  balanceCents: number;
  hipId: string;
  saleId: string;
};

function money(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export function freeLookLabel(left: number) {
  return `${left} free AI look${left === 1 ? "" : "s"} left`;
}

export default function HipAiPaywall({
  offer,
  busy,
  onBuyPack,
  onBuyPass,
  onApprove,
}: {
  offer: HipAiOffer;
  busy: boolean;
  onBuyPack: () => void;
  onBuyPass: () => void;
  onApprove?: () => void;
}) {
  const pack = money(offer.packPriceCents);
  const month = money(offer.monthPassCents ?? offer.salePassCents);
  return (
    <section className="lc-hip-paywall" aria-label="Unlock hip analysis">
      <div className="lc-hip-paywall-preview" aria-hidden="true">
        <p>Estimated value</p>
        <strong>$18,000–$24,000</strong>
        <p>Family sales and comparables stay covered until this hip is unlocked.</p>
      </div>
      <div className="lc-hip-paywall-card">
        <h3>Unlock this hip</h3>
        <p>
          Pedigree, sire, and catalog notes stay free. A 10-hip pack is {pack}. After that, each hip is {money(offer.priceCents)}.
        </p>
        {busy ? <StayblzBriefLoader compact compactLabel="Opening checkout…" /> : null}
        {offer.savedCard && onApprove ? (
          <button type="button" className="lc-hip-paywall-buy" disabled={busy} onClick={onApprove}>
            Approve {pack} for 10 hips
          </button>
        ) : (
          <button type="button" className="lc-hip-paywall-buy" disabled={busy} onClick={onBuyPack}>
            Pay {pack} for 10 hips
          </button>
        )}
        <button type="button" className="lc-hip-paywall-pass" disabled={busy} onClick={onBuyPass}>
          Unlimited pass · {month}/month
        </button>
        <p className="lc-hip-paywall-note">Apple Pay or Google Pay when this phone offers it. Card is the fallback. Checkout uses Stripe test mode.</p>
      </div>
    </section>
  );
}

export function HipAiCardPrompt({
  busy,
  onSave,
  onDismiss,
}: {
  busy: boolean;
  onSave: () => void;
  onDismiss: () => void;
}) {
  return (
    <section className="lc-hip-card-prompt" aria-label="Save a card">
      <p>Save a card for one-tap unlocks. You won't be charged until your free lookups run out.</p>
      {busy ? <StayblzBriefLoader compact compactLabel="Saving a card…" /> : null}
      <button type="button" className="lc-hip-paywall-buy" disabled={busy} onClick={onSave}>
        Save a card
      </button>
      <button type="button" className="lc-hip-paywall-pass" disabled={busy} onClick={onDismiss}>
        Not now
      </button>
    </section>
  );
}
