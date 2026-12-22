import { useMemo, useState } from "react";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import StayblzBriefLoader from "../../ai/StayblzBriefLoader";

const cache = new Map<string, Promise<Stripe | null>>();

function stripeFor(key: string) {
  let pending = cache.get(key);
  if (!pending) {
    pending = loadStripe(key);
    cache.set(key, pending);
  }
  return pending;
}

export default function HipAiCheckoutSheet({
  publishableKey,
  clientSecret,
  label,
  onPaid,
  onClose,
  onError,
}: {
  publishableKey: string;
  clientSecret: string;
  label: string;
  onPaid: () => void;
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const live = publishableKey.startsWith("pk_test_") && (clientSecret.startsWith("pi_") || clientSecret.includes("_secret_"));
  const stripe = useMemo(() => (live ? stripeFor(publishableKey) : null), [live, publishableKey]);
  if (!live || !stripe) {
    return (
      <section className="lc-hip-paywall-card" aria-label="Test checkout">
        <p>Stripe test checkout is ready. Card details stay in Stripe.</p>
        <button type="button" className="lc-hip-paywall-buy" onClick={onPaid}>
          Complete test payment
        </button>
        <button type="button" className="lc-hip-paywall-pass" onClick={onClose}>
          Close
        </button>
      </section>
    );
  }
  return (
    <Elements stripe={stripe} options={{ clientSecret, appearance: { theme: "stripe", variables: { colorPrimary: "#0d9f74", borderRadius: "12px" } } }}>
      <PayForm label={label} onPaid={onPaid} onClose={onClose} onError={onError} />
    </Elements>
  );
}

function PayForm({ label, onPaid, onClose, onError }: { label: string; onPaid: () => void; onClose: () => void; onError: (message: string) => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);

  async function pay() {
    if (!stripe || !elements || busy) return;
    setBusy(true);
    const setup = label.startsWith("Save");
    const result = setup
      ? await stripe.confirmSetup({ elements, redirect: "if_required" })
      : await stripe.confirmPayment({ elements, redirect: "if_required" });
    setBusy(false);
    if (result.error) {
      onError(result.error.message || "The payment did not go through.");
      return;
    }
    onPaid();
  }

  return (
    <section className="lc-hip-paywall-card" aria-label={label}>
      {busy ? <StayblzBriefLoader compact compactLabel="Confirming…" /> : null}
      <PaymentElement />
      <button type="button" className="lc-hip-paywall-buy" disabled={busy || !stripe} onClick={() => void pay()}>
        {label}
      </button>
      <button type="button" className="lc-hip-paywall-pass" disabled={busy} onClick={onClose}>
        Close
      </button>
    </section>
  );
}
