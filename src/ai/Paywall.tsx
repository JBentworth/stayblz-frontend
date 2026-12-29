import { useState } from "react";
import { Link } from "react-router-dom";
import { aiApi } from "./api";
import { AI_INCLUDED_RUNS, AI_OVERAGE, AI_PRICE, isMissingRoute, paymentRequired, type AiStatus } from "./contract";
import { AI_METHODS } from "./homes";

export default function Paywall({
  status,
  onUnlocked,
  onPayment,
}: {
  status: AiStatus;
  onUnlocked: (next: AiStatus) => void;
  onPayment: () => void;
}) {
  const [accepted, setAccepted] = useState(status.hasConsent);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const needsPayment = status.hasPaymentMethod === false;
  const canUnlock = accepted && Boolean(status.consentText) && !needsPayment;

  async function unlock() {
    if (!canUnlock || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await aiApi.consent(status.consentVersion);
      if (next) onUnlocked(next);
      else setError("Stayblz AI did not confirm the agreement. Nothing was unlocked.");
      setBusy(false);
    } catch (reason) {
      if (paymentRequired(reason)) {
        onPayment();
        return;
      }
      if (isMissingRoute(reason)) setError("Stayblz AI consent isn't on this server yet. Nothing was unlocked.");
      else setError(reason instanceof Error ? reason.message : "Stayblz AI could not be unlocked.");
      setBusy(false);
    }
  }

  return (
    <>
      <section className="ai-card gx-glass" aria-labelledby="ai-value-title">
        <p className="ai-micro">What you get</p>
        <h2 id="ai-value-title">Drafts where you already work</h2>
        <ul className="ai-points">
          <li>
            <strong>Race briefing</strong>
            <span>A short briefing on the race page. It does not pick a winner.</span>
          </li>
          <li>
            <strong>Hip analysis</strong>
            <span>A catalog read on the hip. Paid hip prices show before anything is spent.</span>
          </li>
          <li>
            <strong>Invoice draft</strong>
            <span>Turn a barn note into lines on a new invoice. You review every line before a bill is saved or sent.</span>
          </li>
          <li>
            <strong>Ask Stayblz AI</strong>
            <span>The assistant answers from barn records already on Stayblz.</span>
          </li>
        </ul>
      </section>
      <section className="ai-card gx-glass" aria-labelledby="ai-price-title">
        <p className="ai-micro">Stayblz AI</p>
        <h2 id="ai-price-title" className="ai-price">{status.priceLabel || AI_PRICE}</h2>
        <p className="ai-copy">
          {status.priceLabel || AI_PRICE} includes {status.includedRuns || AI_INCLUDED_RUNS} Stayblz AI runs each month.
          Extra runs are {status.overageLabel || AI_OVERAGE} each. Cancel anytime.
        </p>
      </section>
      {needsPayment ? (
        <section className="ai-card gx-glass" aria-labelledby="ai-pay-title">
          <p className="ai-micro">Payment method</p>
          <h2 id="ai-pay-title">Add a card or US bank account</h2>
          <p className="ai-copy">Stayblz AI bills through Stayblz. A card or US bank account has to be on file before it unlocks. Nothing is charged on this screen.</p>
          <Link className="ai-go" to={AI_METHODS}>Add a card or bank account</Link>
        </section>
      ) : (
        <section className="ai-card gx-glass" aria-labelledby="ai-consent-title">
          <p className="ai-micro">Consent</p>
          <h2 id="ai-consent-title">Agree before Stayblz AI opens</h2>
          {status.consentText ? <p className="ai-copy">{status.consentText}</p> : <p className="ai-status">Stayblz hasn't published the Stayblz AI agreement yet.</p>}
          <button type="button" className="ai-consent" role="checkbox" aria-checked={accepted} onClick={() => setAccepted((on) => !on)}>
            <span>I agree to the Stayblz AI terms shown above. {AI_PRICE}, {AI_INCLUDED_RUNS} runs, then {AI_OVERAGE} a run. Cancel anytime.</span>
            <span className="ai-box" aria-hidden="true" />
          </button>
          <button type="button" className="ai-go" disabled={!canUnlock || busy} onClick={() => void unlock()}>
            {busy ? "Starting…" : "Start Stayblz AI"}
          </button>
          {error ? <p className="ai-alert" role="alert">{error}</p> : null}
        </section>
      )}
    </>
  );
}
