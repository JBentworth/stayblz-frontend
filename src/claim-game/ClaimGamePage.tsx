import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../api";
import { StayblzLoading } from "../components/StartupLoader";
import { DATA_TIMEOUT_MS, loadError } from "../components/load/useTimedLoad";
import { markRouteReady } from "../routeReady";
import { claimApi, consentRequired, isMissingRoute, paymentRequired } from "./api";
import Board from "./Board";
import { peekClaimStatusHold, rememberClaimStatusHold } from "./claimStatusHold";
import Gate from "./Gate";
import {
  CLAIM_GAME_FREE,
  CLAIM_GAME_FREE_COPY,
  CLAIM_GAME_PRICE,
  billingHref,
  claimHasBoardAccess,
  subscriptionPrice,
  type ClaimStatus,
} from "./parse";
import { IncludedToggle } from "./ValueExplainer";
import "./claim-game.css";

type Phase = "loading" | "missing" | "error" | "ready";

const FREE_STATUS: ClaimStatus = {
  available: true,
  hasAccess: true,
  hasConsent: true,
  hasPaymentMethod: true,
  complimentary: false,
  planName: "Claim Game",
  priceCents: 0,
  priceFormatted: "Free",
  interval: "",
  consentVersion: "",
  consentText: "",
  billingReturnPath: billingHref(),
};

export default function ClaimGamePage() {
  const held = peekClaimStatusHold();
  const [phase, setPhase] = useState<Phase>(held || CLAIM_GAME_FREE ? "ready" : "loading");
  const [error, setError] = useState("");
  const [slow, setSlow] = useState(false);
  const [status, setStatus] = useState<ClaimStatus | null>(held ?? (CLAIM_GAME_FREE ? FREE_STATUS : null));
  const [payHref, setPayHref] = useState(held && !held.hasPaymentMethod && !CLAIM_GAME_FREE ? held.billingReturnPath : "");
  const [needsConsent, setNeedsConsent] = useState(false);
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
    const keepShowing = Boolean(peekClaimStatusHold()) || CLAIM_GAME_FREE;
    if (!keepShowing) {
      setPhase("loading");
      setError("");
      setSlow(false);
    }
    const slowTimer = window.setTimeout(() => {
      if (mine === loadGen.current) setSlow(true);
    }, DATA_TIMEOUT_MS);
    try {
      const next = await claimApi.status(controller.signal, { background: keepShowing });
      if (mine !== loadGen.current) return;
      if (controller.signal.aborted) {
        if (!unmount?.aborted) void load(unmount);
        return;
      }
      if (!next) {
        rememberClaimStatusHold(null);
        setStatus(null);
        setPhase("missing");
        return;
      }
      const ready = CLAIM_GAME_FREE ? { ...next, hasAccess: next.available !== false, complimentary: next.complimentary } : next;
      rememberClaimStatusHold(ready);
      setStatus(ready);
      setNeedsConsent(!CLAIM_GAME_FREE && !next.hasAccess && !next.complimentary && !next.hasConsent);
      setPayHref(CLAIM_GAME_FREE || next.hasPaymentMethod ? "" : next.billingReturnPath);
      setPhase("ready");
    } catch (reason) {
      if (mine !== loadGen.current || unmount?.aborted) return;
      if (controller.signal.aborted) {
        void load(unmount);
        return;
      }
      if (consentRequired(reason) || (CLAIM_GAME_FREE && reason instanceof ApiError && reason.status === 402 && !paymentRequired(reason))) {
        setNeedsConsent(true);
        setStatus({ ...FREE_STATUS, hasAccess: false, hasConsent: false });
        setPhase("ready");
        return;
      }
      const href = paymentRequired(reason);
      if (href && !CLAIM_GAME_FREE) {
        rememberClaimStatusHold(null);
        setPayHref(href);
        setStatus(null);
        setPhase("ready");
        return;
      }
      if (isMissingRoute(reason)) {
        rememberClaimStatusHold(null);
        setStatus(null);
        setPhase("missing");
        return;
      }
      if (CLAIM_GAME_FREE) {
        setStatus(FREE_STATUS);
        setPhase("ready");
        return;
      }
      if (keepShowing) return;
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
    if (CLAIM_GAME_FREE) return;
    setPayHref(href);
  }, []);

  const onConsentRequired = useCallback(() => {
    setNeedsConsent(true);
    setStatus((current) => ({ ...(current ?? FREE_STATUS), hasAccess: false, hasConsent: false }));
  }, []);

  const complimentary = Boolean(status?.complimentary);
  const needsPayment = !CLAIM_GAME_FREE && Boolean(payHref) && !status?.hasAccess && !complimentary;
  const showBoard = Boolean(
    phase !== "missing"
    && status?.available !== false
    && ((CLAIM_GAME_FREE && !needsConsent) || (status && claimHasBoardAccess(status) && !needsPayment && !needsConsent)),
  );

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
          {CLAIM_GAME_FREE && phase === "ready" ? <p className="cg-comp gx-glass">Free while we refine it</p> : complimentary && phase === "ready" ? <p className="cg-comp gx-glass">Complimentary access</p> : null}
        </div>
        <h1>Claim Game</h1>
        {comingSoon ? null : <p className="cg-lede">{CLAIM_GAME_FREE ? CLAIM_GAME_FREE_COPY : "This week's value picks, with the reasons to claim and a place for your targets."}</p>}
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
            hasPaymentMethod: CLAIM_GAME_FREE,
            complimentary: false,
            planName: "",
            priceCents: null,
            priceFormatted: "",
            interval: "",
            consentVersion: "",
            consentText: "",
            billingReturnPath: payHref || billingHref(),
          }}
          needsPayment={needsPayment || (!CLAIM_GAME_FREE && !status?.hasPaymentMethod)}
          onStatus={(next) => {
            setStatus(next);
            setNeedsConsent(false);
            setPayHref(CLAIM_GAME_FREE || next.hasPaymentMethod ? "" : next.billingReturnPath);
          }}
          onPayment={onPayment}
        />
      ) : null}
      {showBoard ? (
        <Board
          onPayment={onPayment}
          onConsentRequired={onConsentRequired}
        />
      ) : null}
    </div>
  );
}
