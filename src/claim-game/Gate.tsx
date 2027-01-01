import { useState } from "react";
import { Link } from "react-router-dom";
import CheckoutDialog from "../components/billing/CheckoutDialog";
import type { CatalogItem } from "../components/billing/billingApi";
import { claimApi, isMissingRoute, paymentRequired, subscriptionRequired } from "./api";
import {
  claimConsentCopy,
  claimGameCheckoutPlan,
  claimGameIsFree,
  subscriptionPrice,
  type ClaimStatus,
} from "./parse";
import ValueExplainer from "./ValueExplainer";

function checkoutItem(status: ClaimStatus): CatalogItem | null {
  const plan = claimGameCheckoutPlan(status);
  if (!plan) return null;
  return {
    id: plan.id,
    kind: "plan",
    family: "claim_game",
    name: plan.name,
    description: "Claim Game board, picks, and targets.",
    amount: plan.amount,
    currency: "usd",
    interval: plan.interval,
    trialDays: 0,
    features: ["claim_game"],
    effect: null,
    effectDays: null,
  };
}

export default function Gate({
  status,
  needsPayment,
  onStatus,
  onPayment,
  onSubscribed,
}: {
  status: ClaimStatus;
  needsPayment: boolean;
  onStatus: (next: ClaimStatus) => void;
  onPayment: (href: string) => void;
  onSubscribed: () => void;
}) {
  const free = claimGameIsFree(status);
  const [accepted, setAccepted] = useState(status.hasConsent);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const price = subscriptionPrice(status);
  const consentCopy = claimConsentCopy(status);
  const plan = checkoutItem(status);
  const needsSubscribe = !free && status.hasConsent && !status.hasAccess && !status.complimentary;
  const canUnlock = accepted && Boolean(consentCopy);

  async function unlock() {
    if (!canUnlock || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await claimApi.consent(status.consentVersion);
      if (next) onStatus(next);
      else onStatus({ ...status, hasConsent: true });
      onSubscribed();
    } catch (reason) {
      if (subscriptionRequired(reason)) {
        onStatus({ ...status, hasConsent: true, hasAccess: false });
      } else {
        const href = paymentRequired(reason);
        if (href) onPayment(href);
        else if (isMissingRoute(reason)) setError("Claim Game consent isn't on this server yet. Nothing was unlocked.");
        else setError(reason instanceof Error ? reason.message : "Claim Game could not be unlocked.");
      }
      setBusy(false);
    }
  }

  return (
    <>
      <ValueExplainer price={price} free={free} />
      {!status.hasConsent || free ? (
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
      ) : needsSubscribe ? (
        <section className="cg-card gx-glass" aria-labelledby="cg-pay-title">
          <p className="cg-micro">Subscription</p>
          <h2 id="cg-pay-title">Subscribe to Claim Game</h2>
          {price ? (
            <p className="cg-copy">Claim Game is {price}. Subscribe to open the board, picks, and targets.</p>
          ) : (
            <p className="cg-copy">Claim Game needs a subscription before it opens.</p>
          )}
          {plan ? (
            <button type="button" className="cg-go" onClick={() => setCheckoutOpen(true)}>
              Subscribe
            </button>
          ) : (
            <p className="cg-status" role="status">Claim Game isn't available to subscribe right now.</p>
          )}
          {checkoutOpen && plan ? (
            <CheckoutDialog
              item={plan}
              onClose={() => {
                setCheckoutOpen(false);
                onSubscribed();
              }}
              onDone={onSubscribed}
            />
          ) : null}
        </section>
      ) : needsPayment && !free ? (
        <section className="cg-card gx-glass" aria-labelledby="cg-pay-title">
          <p className="cg-micro">Payment method</p>
          <h2 id="cg-pay-title">Add a card or US bank account</h2>
          <p className="cg-copy">Claim Game bills through Stayblz. A card or US bank account has to be on file before it unlocks. Nothing is charged on this screen.</p>
          <Link className="cg-go" to={status.billingReturnPath}>Add a card or bank account</Link>
        </section>
      ) : null}
    </>
  );
}
