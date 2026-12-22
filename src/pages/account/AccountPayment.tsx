import { useEffect, useState } from "react";
import { api } from "../../api";
import AccountHeader from "./AccountNav";

type Card = { brand: string; last4: string; wallet: string } | null;

export default function AccountPayment() {
  const [card, setCard] = useState<Card>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<{ card: Card }>("/api/ai/hip-analysis/payment-method")
      .then((body) => setCard(body.card))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "The payment method could not be loaded."));
  }, []);

  async function remove() {
    await api.delete("/api/ai/hip-analysis/payment-method");
    setCard(null);
  }

  return (
    <div className="as-page">
      <AccountHeader title="Payment method" intro="The card stays in Stripe. Stayblz only shows the brand and last four digits." />
      {error ? <p role="alert">{error}</p> : null}
      {card ? (
        <p>
          {card.brand} ···· {card.last4}
          <button type="button" onClick={() => void remove()}>
            Remove
          </button>
        </p>
      ) : (
        <p>No card saved.</p>
      )}
    </div>
  );
}
