import { useMemo } from "react";
import { createPortal } from "react-dom";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import Modal from "../Modal";
import { dollars, type UnlockQuote } from "./saleCatalog";

const stripeCache = new Map<string, Promise<Stripe | null>>();

function stripeFor(key: string) {
  let pending = stripeCache.get(key);
  if (!pending) {
    pending = loadStripe(key);
    stripeCache.set(key, pending);
  }
  return pending;
}

function realQuote(quote: UnlockQuote) {
  const secret = quote.clientSecret;
  return quote.publishableKey.startsWith("pk_") && secret.includes("_secret_") && (secret.startsWith("pi_") || secret.startsWith("cs_") || secret.startsWith("seti_"));
}

/** Bottom-sheet unlock. Card numbers stay in Stripe. A mock quote (no publishable key) still shows the price, the fee, and Pay. */
export default function CatalogCheckout({
  quote,
  phase,
  onAuthorizing,
  onPay,
  onClose,
  onPaid,
  onError,
}: {
  quote: UnlockQuote;
  phase: "ready" | "authorizing" | "finding";
  onAuthorizing: () => void;
  onPay: () => void;
  onClose: () => void;
  onPaid: () => void;
  onError: (message: string) => void;
}) {
  const price = dollars(quote.priceCents, quote.currency);
  const fee = dollars(quote.cardFeeCents, quote.currency);
  const total = dollars(quote.priceCents + quote.cardFeeCents, quote.currency);
  const live = realQuote(quote);
  const stripe = useMemo(() => (live ? stripeFor(quote.publishableKey) : null), [live, quote.publishableKey]);
  const busy = phase !== "ready";
  const payLabel = phase === "authorizing" ? "Authorizing…" : phase === "finding" ? "Finding catalog page…" : `Pay ${total}`;

  const summary = (
    <>
      <h2 className="sc-pay-title">Unlock catalog page</h2>
      <dl className="sc-pay-rows">
        <div><dt>Catalog page</dt><dd>{price}</dd></div>
        <div><dt>Card fee</dt><dd>{fee}</dd></div>
        <div className="is-total"><dt>Total</dt><dd>{total}</dd></div>
      </dl>
      <p className="sc-pay-note">You're only charged if the page is found.</p>
      {phase === "authorizing" && <p className="sc-pay-status" role="status">Authorizing…</p>}
      {phase === "finding" && <p className="sc-pay-status" role="status">Finding catalog page…</p>}
    </>
  );

  const sheet = (
    <Modal className="sc-pay gx-glass gx-layer" label="Unlock catalog page" onClose={busy ? () => undefined : onClose}>
      {summary}
      {live && stripe ? (
        <Elements
          stripe={stripe}
          options={{
            clientSecret: quote.clientSecret,
            appearance: {
              theme: "stripe",
              variables: { colorPrimary: "#0d9f74", borderRadius: "12px", fontFamily: "Archivo, Segoe UI, sans-serif" },
            },
          }}
        >
          <StripePay price={total} busy={busy} onAuthorizing={onAuthorizing} onPaid={onPaid} onError={onError} />
        </Elements>
      ) : (
        <div className="sc-pay-test">
          <div className="sc-pay-slot" aria-label="Payment">
            <p>Apple Pay and Google Pay appear here when this device offers them.</p>
            <p>Card details stay in Stripe test mode.</p>
          </div>
          <button type="button" className="sc-tap" disabled={busy} onClick={onPay}>{payLabel}</button>
        </div>
      )}
      <button type="button" className="sc-tap is-quiet" disabled={busy} onClick={onClose}>Close</button>
    </Modal>
  );
  return createPortal(sheet, document.body);
}

function StripePay({
  price,
  busy,
  onAuthorizing,
  onPaid,
  onError,
}: {
  price: string;
  busy: boolean;
  onAuthorizing: () => void;
  onPaid: () => void;
  onError: (message: string) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();

  async function pay() {
    if (!stripe || !elements || busy) return;
    onAuthorizing();
    const result = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
      confirmParams: { return_url: window.location.href },
    });
    if (result.error) {
      onError(result.error.message || "The payment did not go through. You were not charged for a missing page.");
      return;
    }
    onPaid();
  }

  return (
    <div className="sc-pay-element">
      <PaymentElement />
      <button type="button" className="sc-tap" disabled={busy || !stripe} onClick={() => void pay()}>
        {busy ? "Authorizing…" : `Pay ${price}`}
      </button>
    </div>
  );
}
