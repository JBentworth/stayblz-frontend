import { useState } from "react";
import { Link } from "react-router-dom";
import { claimApi, isMissingRoute, paymentRequired } from "./api";
import { subscriptionPrice, type ClaimStatus } from "./parse";

export default function Gate({
  status,
  needsPayment,
  onStatus,
  onPayment,
}: {
  status: ClaimStatus;
  needsPayment: boolean;
  onStatus: (next: ClaimStatus) => void;
  onPayment: (href: string) => void;
}) {
  const [accepted, setAccepted] = useState(status.hasConsent);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const price = subscriptionPrice(status);
  const canUnlock = accepted && Boolean(status.consentText) && !needsPayment;

  async function unlock() {
    if (!canUnlock || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await claimApi.consent(status.consentVersion);
      if (next?.hasAccess) onStatus(next);
      else if (next) onStatus(next);
      else onStatus({ ...status, hasConsent: true });
    } catch (reason) {
      const href = paymentRequired(reason);
      if (href) onPayment(href);
      else if (isMissingRoute(reason)) setError("Claim Game consent isn't on this server yet. Nothing was unlocked.");
      else setError(reason instanceof Error ? reason.message : "Claim Game could not be unlocked.");
      setBusy(false);
    }
  }

  return (
    <>
      <section className="cg-card gx-glass" aria-labelledby="cg-intro-title">
        <p className="cg-micro">What it does</p>
        <h2 id="cg-intro-title">Scouting board for claiming races</h2>
        <ul className="cg-points">
          <li>Upcoming claiming and optional-claiming entries, grouped by price tier.</li>
          <li>A target stallion, sex, and track filters, plus a saved scouting profile.</li>
          <li>A watchlist and post-time alert hooks for the horses you mark.</li>
          <li>One tap sends a scouted horse to Virtual Stayblz for race-day and re-entry alerts.</li>
        </ul>
        <p className="cg-copy">Horses appear only when the race office publishes them.</p>
      </section>
      <section className="cg-card gx-glass" aria-labelledby="cg-price-title">
        <p className="cg-micro">Stayblz subscription</p>
        <h2 id="cg-price-title" className="cg-price">{price}</h2>
        {status.planName ? <p className="cg-micro">{status.planName}</p> : null}
        <p className="cg-copy">Stayblz bills Claim Game at {price}. The price is shown before first use.</p>
      </section>
      {needsPayment ? (
        <section className="cg-card gx-glass" aria-labelledby="cg-pay-title">
          <p className="cg-micro">Payment method</p>
          <h2 id="cg-pay-title">Add a card or US bank account</h2>
          <p className="cg-copy">Claim Game bills through Stayblz. A card or US bank account has to be on file before it unlocks. Nothing is charged on this screen.</p>
          <Link className="cg-go" to={status.billingReturnPath}>Add a card or bank account</Link>
        </section>
      ) : (
        <section className="cg-card gx-glass" aria-labelledby="cg-consent-title">
          <p className="cg-micro">Consent</p>
          <h2 id="cg-consent-title">Agree before Claim Game opens</h2>
          {status.consentText ? <p className="cg-copy">{status.consentText}</p> : <p className="cg-status">Stayblz hasn't published the Claim Game consent text yet.</p>}
          <button type="button" className="cg-consent" role="checkbox" aria-checked={accepted} onClick={() => setAccepted((on) => !on)}>
            <span>I agree to the Claim Game terms shown above.</span>
            <span className="cg-box" aria-hidden="true" />
          </button>
          <button type="button" className="cg-go" disabled={!canUnlock || busy} onClick={() => void unlock()}>
            {busy ? "Unlocking…" : "Unlock Claim Game"}
          </button>
          {error ? <p className="cg-alert" role="alert">{error}</p> : null}
        </section>
      )}
    </>
  );
}
