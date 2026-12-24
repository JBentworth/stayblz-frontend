import { useEffect, useState } from "react";
import { api, ApiError } from "../../api";
import { billingApi, type Method } from "../../components/billing/billingApi";
import AccountHeader from "./AccountNav";

type Card = { brand: string; last4: string; wallet: string } | null;

const HIP_CARD = "/api/ai/hip-analysis/payment-method";

function hipRouteShadowed(reason: unknown) {
  return reason instanceof ApiError && (reason.status === 404 || reason.code === "hip_job_missing");
}

function cardFromBilling(methods: Method[], defaultId: string | null | undefined): Card {
  const cards = methods.filter((method) => method.type === "card" && method.last4);
  const picked = cards.find((method) => method.id === defaultId) ?? cards[0];
  if (!picked) return null;
  return { brand: picked.brand || "Card", last4: picked.last4, wallet: "" };
}

async function loadSavedCard(): Promise<{ card: Card; source: "hip" | "billing" }> {
  try {
    const body = await api.get<{ card: Card }>(HIP_CARD);
    return { card: body.card ?? null, source: "hip" };
  } catch (reason) {
    if (!hipRouteShadowed(reason)) throw reason;
    // GET /api/ai/hip-analysis/:jobId currently catches "payment-method" as a job id.
    try {
      const overview = await billingApi.overview();
      return { card: cardFromBilling(overview.methods, overview.profile?.defaultMethodId), source: "billing" };
    } catch {
      return { card: null, source: "billing" };
    }
  }
}

export default function AccountPayment() {
  const [card, setCard] = useState<Card>(null);
  const [source, setSource] = useState<"hip" | "billing">("hip");
  const [billingId, setBillingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadSavedCard()
      .then(async (next) => {
        if (cancelled) return;
        setCard(next.card);
        setSource(next.source);
        if (next.source === "billing" && next.card) {
          const overview = await billingApi.overview().catch(() => null);
          const match = overview?.methods.find((method) => method.type === "card" && method.last4 === next.card?.last4);
          if (!cancelled) setBillingId(match?.id ?? overview?.profile?.defaultMethodId ?? null);
        }
        if (!cancelled) setReady(true);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setError(reason instanceof Error ? reason.message : "The payment method could not be loaded.");
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function remove() {
    setError("");
    try {
      if (source === "hip") {
        try {
          await api.delete(HIP_CARD);
        } catch (reason) {
          if (!hipRouteShadowed(reason)) throw reason;
          const overview = await billingApi.overview();
          const id = billingId ?? overview.profile?.defaultMethodId ?? overview.methods.find((method) => method.type === "card")?.id;
          if (id) await billingApi.removeMethod(id);
        }
      } else if (billingId) {
        await billingApi.removeMethod(billingId);
      }
      setCard(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The card could not be removed.");
    }
  }

  return (
    <div className="as-page">
      <AccountHeader title="Payment method" intro="The card stays in Stripe. Stayblz only shows the brand and last four digits." />
      {error ? <p role="alert">{error}</p> : null}
      {!ready ? (
        <p role="status">Loading payment method…</p>
      ) : card ? (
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
