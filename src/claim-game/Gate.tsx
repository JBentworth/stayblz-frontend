import { useState } from "react";
import { Link } from "react-router-dom";
import { claimApi, isMissingRoute, paymentRequired } from "./api";
import { CLAIM_GAME_FREE, claimConsentCopy, subscriptionPrice, type ClaimStatus } from "./parse";
import ValueExplainer from "./ValueExplainer";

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
  const consentCopy = claimConsentCopy(status);
  const canUnlock = accepted && Boolean(consentCopy) && (CLAIM_GAME_FREE || !needsPayment);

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
      <ValueExplainer price={price} />
      {needsPayment && !CLAIM_GAME_FREE ? (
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
          {consentCopy ? <p className="cg-copy">{consentCopy}</p> : <p className="cg-status">Stayblz hasn't published the Claim Game consent text yet.</p>}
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
