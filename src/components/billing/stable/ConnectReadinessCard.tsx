import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { rememberProcessor, useProcessor } from "../processor/processor";
import { connectReadiness } from "./connectReadiness";
import { useStableBilling, type Merchant } from "./stableBillingApi";
import type { ProcessorConfig } from "../processor/processor";
import { billingSetupVisitKey, peekVisit, rememberVisit } from "../../../visitCache";

/** Give a slow Stripe Connect check a short ceiling so the card never sits on Checking…. */
export const CONNECT_SETUP_TIMEOUT_MS = 5_000;

type SetupPayload = {
  merchant: Merchant | null;
  suggested: { legalName: string; statementName: string; invoicePrefix: string };
  processor?: ProcessorConfig;
  needsNewSetup?: boolean;
};

/** Barn-scoped Stripe Connect and payout readiness. Reads GET /setup for the stable in the sidebar. */
export default function ConnectReadinessCard({
  role,
  fallbackMerchant = null,
  fallbackReady = false,
}: {
  role?: string;
  fallbackMerchant?: Merchant | null;
  /** True after GET /overview succeeded for this barn, so a failed setup read can fall back honestly. */
  fallbackReady?: boolean;
}) {
  const billing = useStableBilling();
  const processor = useProcessor();
  const { pathname } = useLocation();
  const onPayouts = pathname.startsWith("/workspace/billing/payouts");
  const cacheKey = billingSetupVisitKey(billing.stableId);
  const [setupData, setSetupData] = useState<SetupPayload | null>(() => peekVisit<SetupPayload>(cacheKey) ?? null);
  const [setupError, setSetupError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);
  const [opening, setOpening] = useState(false);
  const [actionError, setActionError] = useState("");
  const owner = role === "owner";

  useEffect(() => {
    const held = peekVisit<SetupPayload>(cacheKey) ?? null;
    setSetupData(held);
    setSetupError("");
    const controller = new AbortController();
    let live = true;
    billing
      .setup({ signal: controller.signal, timeoutMs: CONNECT_SETUP_TIMEOUT_MS })
      .then((next) => {
        if (!live) return;
        rememberVisit(cacheKey, next);
        setSetupData(next);
        setSetupError("");
      })
      .catch((err) => {
        if (!live || controller.signal.aborted) return;
        setSetupError(err instanceof Error ? err.message : "Stripe Connect and payout readiness couldn't be checked.");
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [billing.stableId, cacheKey, reloadTick]);

  useEffect(() => rememberProcessor(setupData?.processor), [setupData]);

  const setupFailed = !!setupError && !setupData;
  const merchant = setupData ? setupData.merchant : fallbackReady ? fallbackMerchant : null;
  const status =
    setupData || fallbackReady
      ? connectReadiness(merchant, { needsNewSetup: setupData?.needsNewSetup === true, processor: setupData?.processor ?? processor })
      : null;
  const failed = setupFailed && !fallbackReady;
  const checking = !status && !failed;

  async function finishOnboarding() {
    setActionError("");
    setOpening(true);
    try {
      const { url } = await billing.onboarding();
      if (url && /^https:\/\//.test(url)) return window.location.assign(url);
      window.location.assign("/workspace/billing/settings");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "The payment processor couldn't be reached. Try again in a minute.");
    } finally {
      setOpening(false);
    }
  }

  return (
    <section className="bl-card gx-glass bl-connect" aria-labelledby="sb-connect-h">
      <div className="bl-card-head">
        <h2 id="sb-connect-h">Stripe Connect & Payout Readiness</h2>
        {status ? (
          <span className={`bl-pill ${status.kind === "ready" ? "is-ok" : status.kind === "pending" ? "is-warn" : "is-danger"}`}>{status.badge}</span>
        ) : failed ? (
          <span className="bl-pill is-warn">Status unavailable</span>
        ) : (
          <span className="bl-pill is-info">Checking…</span>
        )}
      </div>
      {checking ? (
        <p className="bl-muted" role="status">
          Checking Stripe Connect and payout readiness for this barn…
        </p>
      ) : failed ? (
        <>
          <p className="bl-error" role="alert">
            {setupError || "Stripe Connect and payout readiness couldn't be checked."} This barn's connection isn't assumed from a failed status read.
          </p>
          <div className="bl-actions">
            <button type="button" className="btn btn-primary" onClick={() => setReloadTick((n) => n + 1)}>
              Try again
            </button>
          </div>
        </>
      ) : status ? (
        <>
          {setupFailed ? (
            <p className="bl-muted" role="status">
              The setup status read failed, so this card is using the billing overview for this barn.
            </p>
          ) : null}
          <p className="bl-muted">{status.detail}</p>
          {status.requirements.length > 0 ? (
            <ul className="bl-connect-reqs">
              {status.requirements.map((row) => (
                <li key={row}>{row}</li>
              ))}
            </ul>
          ) : null}
          {status.kind !== "ready" ? (
            owner ? (
              <div className="bl-actions">
                {status.kind === "not_connected" ? (
                  <Link className="btn btn-primary" to="/workspace/billing/settings">
                    {status.action}
                  </Link>
                ) : (
                  <button type="button" className="btn btn-primary" disabled={opening} onClick={() => void finishOnboarding()}>
                    {opening ? "Opening…" : status.action}
                  </button>
                )}
                <Link className="btn btn-quiet" to="/workspace/billing/settings">
                  Payments settings
                </Link>
              </div>
            ) : (
              <p className="bl-muted">Ask the stable's owner to connect Stripe and finish payout setup.</p>
            )
          ) : onPayouts ? null : (
            <div className="bl-actions">
              <Link className="btn btn-quiet" to="/workspace/billing/payouts">
                View payouts
              </Link>
            </div>
          )}
          {actionError ? (
            <p className="bl-error" role="alert">
              {actionError}
            </p>
          ) : null}
        </>
      ) : (
        <p className="bl-muted" role="status">
          Checking Stripe Connect and payout readiness for this barn…
        </p>
      )}
    </section>
  );
}
