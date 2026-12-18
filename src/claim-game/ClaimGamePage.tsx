import { useCallback, useEffect, useState } from "react";
import { claimApi, isMissingRoute, paymentRequired } from "./api";
import Board from "./Board";
import Gate from "./Gate";
import { billingHref, type ClaimStatus } from "./parse";
import "./claim-game.css";

type Phase = "loading" | "missing" | "error" | "ready";

export default function ClaimGamePage() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState("");
  const [status, setStatus] = useState<ClaimStatus | null>(null);
  const [payHref, setPayHref] = useState("");

  const load = useCallback(async () => {
    setPhase("loading");
    setError("");
    try {
      const next = await claimApi.status();
      if (!next) {
        setStatus(null);
        setPhase("missing");
        return;
      }
      setStatus(next);
      setPayHref(next.hasPaymentMethod ? "" : next.billingReturnPath);
      setPhase("ready");
    } catch (reason) {
      const href = paymentRequired(reason);
      if (href) {
        setPayHref(href);
        setStatus(null);
        setPhase("ready");
        return;
      }
      if (isMissingRoute(reason)) {
        setPhase("missing");
        return;
      }
      setError(reason instanceof Error ? reason.message : "Claim Game could not be opened.");
      setPhase("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const needsPayment = Boolean(payHref) && !status?.hasAccess;
  const showBoard = Boolean(status?.hasAccess) && !needsPayment;
  const showPending = Boolean(status && !status.available && !status.hasAccess && !needsPayment);

  return (
    <div className="cg-page">
      <header className="cg-head">
        <p className="cg-micro">Stayblz Pro</p>
        <h1>Claim Game</h1>
        <p className="cg-lede">A claiming-race scouting board. Price tiers, a target stallion, a watchlist, and Virtual Stayblz tracking.</p>
      </header>
      {phase === "loading" ? <p className="cg-status" role="status">Opening Claim Game…</p> : null}
      {phase === "error" ? (
        <section className="cg-empty gx-glass" role="alert">
          <h2>Claim Game didn't open</h2>
          <p className="cg-copy">{error}</p>
          <button type="button" className="cg-quiet" onClick={() => void load()}>Try again</button>
        </section>
      ) : null}
      {phase === "missing" ? (
        <section className="cg-empty gx-glass">
          <h2>Claim Game isn't on this server yet</h2>
          <p className="cg-copy">The scouting board stays empty until Stayblz publishes claiming entries. No sample horses are shown.</p>
        </section>
      ) : null}
      {phase === "ready" && showPending && status ? (
        <section className="cg-empty gx-glass">
          <h2>Claim Game isn't turned on yet</h2>
          <p className="cg-copy">Stayblz hasn't opened Claim Game on this account. The price and the board appear here when it does. No sample horses are shown.</p>
        </section>
      ) : null}
      {phase === "ready" && !showBoard && !showPending ? (
        <Gate
          status={status ?? {
            available: true,
            hasAccess: false,
            hasConsent: false,
            hasPaymentMethod: false,
            planName: "",
            priceCents: null,
            priceFormatted: "",
            interval: "",
            consentVersion: "",
            consentText: "",
            billingReturnPath: payHref || billingHref(),
          }}
          needsPayment={needsPayment || !status?.hasPaymentMethod}
          onStatus={(next) => {
            setStatus(next);
            setPayHref(next.hasPaymentMethod ? "" : next.billingReturnPath);
          }}
          onPayment={(href) => setPayHref(href)}
        />
      ) : null}
      {showBoard ? <Board onPayment={(href) => setPayHref(href)} /> : null}
    </div>
  );
}
