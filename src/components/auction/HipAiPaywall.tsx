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
  arm: string;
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
}: {
  offer: HipAiOffer;
  busy: boolean;
  onBuyPack: () => void;
  onBuyPass: () => void;
}) {
  return (
    <section className="lc-hip-paywall" aria-label="Unlock hip analysis">
      <div className="lc-hip-paywall-preview" aria-hidden="true">
        <p>Estimated value</p>
        <strong>$18,000–$24,000</strong>
        <p>Family sales and comparables stay covered until this hip is unlocked.</p>
      </div>
      <div className="lc-hip-paywall-card">
        <h3>Unlock this hip</h3>
        <p>Pedigree, sire, and catalog notes stay free. A 10-hip pack is {money(offer.packPriceCents)}, then each hip is {money(offer.priceCents)}.</p>
        {busy ? <StayblzBriefLoader compact compactLabel="Opening checkout…" /> : null}
        <button type="button" className="lc-hip-paywall-buy" disabled={busy} onClick={onBuyPack}>
          Pay {money(offer.packPriceCents)} for 10 hips
        </button>
        <button type="button" className="lc-hip-paywall-pass" disabled={busy} onClick={onBuyPass}>
          Sale pass · {money(offer.salePassCents)}
        </button>
        <p className="lc-hip-paywall-note">Apple Pay or Google Pay when this phone offers it. Card is the fallback. Test checkout does not charge a card.</p>
      </div>
    </section>
  );
}
