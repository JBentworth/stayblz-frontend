import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../api";
import { StayblzLoading } from "../components/StartupLoader";
import { DATA_TIMEOUT_MS, loadError } from "../components/load/useTimedLoad";
import { markRouteReady } from "../routeReady";
import { claimApi, isMissingRoute, paymentRequired } from "./api";
import Board from "./Board";
import Gate from "./Gate";
import { CLAIM_GAME_PRICE, billingHref, subscriptionPrice, type ClaimStatus } from "./parse";
import { IncludedToggle } from "./ValueExplainer";
import "./claim-game.css";

type Phase = "loading" | "missing" | "error" | "ready";

export default function ClaimGamePage() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState("");
  const [slow, setSlow] = useState(false);
  const [status, setStatus] = useState<ClaimStatus | null>(null);
  const [payHref, setPayHref] = useState("");
  const loadGen = useRef(0);
  const loadAbort = useRef<AbortController | null>(null);

  const load = useCallback(async (unmount?: AbortSignal) => {
    const mine = ++loadGen.current;
    loadAbort.current?.abort();
    const controller = new AbortController();
    loadAbort.current = controller;
    const onUnmount = () => controller.abort();
    if (unmount?.aborted) controller.abort();
    else unmount?.addEventListener("abort", onUnmount, { once: true });
    setPhase("loading");
    setError("");
    setSlow(false);
    const slowTimer = window.setTimeout(() => {
      if (mine === loadGen.current) setSlow(true);
    }, DATA_TIMEOUT_MS);
    try {
      // Wait for the status read itself. An 8s client abort was dropping answers the server still returned.
      const next = await claimApi.status(controller.signal);
      if (mine !== loadGen.current) return;
      if (controller.signal.aborted) {
        if (!unmount?.aborted) void load(unmount);
        return;
      }
      if (!next) {
        setStatus(null);
        setPhase("missing");
        return;
      }
      setStatus(next);
      setPayHref(next.hasPaymentMethod ? "" : next.billingReturnPath);
      setPhase("ready");
    } catch (reason) {
      if (mine !== loadGen.current || unmount?.aborted) return;
      if (controller.signal.aborted) {
        void load(unmount);
        return;
      }
      const href = paymentRequired(reason);
      if (href) {
        setPayHref(href);
        setStatus(null);
        setPhase("ready");
        return;
      }
      if (isMissingRoute(reason)) {
        setStatus(null);
        setPhase("missing");
        return;
      }
      setError(loadError(reason, reason instanceof ApiError && reason.code === "timeout"));
      setPhase("error");
    } finally {
      window.clearTimeout(slowTimer);
      unmount?.removeEventListener("abort", onUnmount);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => {
      loadGen.current += 1;
      controller.abort();
      loadAbort.current?.abort();
    };
  }, [load]);

  const onPayment = useCallback((href: string) => {
    setPayHref(href);
  }, []);

  const complimentary = Boolean(status?.complimentary);
  const needsPayment = Boolean(payHref) && !status?.hasAccess && !complimentary;
  const showBoard = Boolean(status && (status.hasAccess || status.complimentary) && !needsPayment);

  useEffect(() => {
    if (phase === "loading") return;
    if (!showBoard) markRouteReady();
  }, [phase, showBoard]);
  const showPending = Boolean(status && !status.available && !showBoard && !needsPayment);
  const comingSoon = phase === "missing" || showPending;
  const price = status ? subscriptionPrice(status) : CLAIM_GAME_PRICE;

  return (
    <div className="cg-page">
      <div id="page-note-slot" />
      <header className="cg-head">
        <div className="cg-kicker">
          <p className="cg-micro">Stayblz</p>
          {complimentary && phase === "ready" ? <p className="cg-comp gx-glass">Complimentary access</p> : null}
        </div>
        <h1>Claim Game</h1>
        {comingSoon ? null : <p className="cg-lede">This week's value picks, with the reasons to claim and a place for your targets.</p>}
        {showBoard && status ? <IncludedToggle price={price} complimentary={status.complimentary} /> : null}
      </header>
      {phase === "loading" ? (
        <StayblzLoading label={slow ? "Still opening Claim Game…" : "Opening Claim Game…"} />
      ) : null}
      {comingSoon ? (
        <section className="cg-empty gx-glass">
          <p className="cg-micro">Coming soon</p>
          <h2>Claim Game is on the way</h2>
          <p className="cg-copy">It will be a claiming-race board for the horses the race office publishes. Nothing is listed until that board is on.</p>
        </section>
      ) : null}
      {phase === "error" ? (
        <section className="cg-empty gx-glass cg-error" role="alert">
          <h2>Claim Game didn't open</h2>
          <p className="cg-copy">{error}</p>
          <button type="button" className="cg-go" onClick={() => void load()}>Retry</button>
        </section>
      ) : null}
      {phase === "ready" && !showBoard && !showPending ? (
        <Gate
          status={status ?? {
            available: true,
            hasAccess: false,
            hasConsent: false,
            hasPaymentMethod: false,
            complimentary: false,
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
          onPayment={onPayment}
        />
      ) : null}
      {showBoard ? <Board onPayment={onPayment} /> : null}
    </div>
  );
}
