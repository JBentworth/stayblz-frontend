import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { rememberProcessor, useProcessor } from "../processor/processor";
import { useLoad } from "../useLoad";
import { connectReadiness } from "./connectReadiness";
import { useStableBilling, type Merchant } from "./stableBillingApi";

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
  const setup = useLoad(() => billing.setup(), [billing]);
  const [opening, setOpening] = useState(false);
  const [actionError, setActionError] = useState("");
  const owner = role === "owner";

  useEffect(() => rememberProcessor(setup.data?.processor), [setup.data]);

  const setupFailed = !!setup.error && !setup.data;
  const merchant = setup.data ? setup.data.merchant : fallbackReady ? fallbackMerchant : null;
  const status =
    setup.data || (setupFailed && fallbackReady)
      ? connectReadiness(merchant, { needsNewSetup: setup.data?.needsNewSetup === true, processor: setup.data?.processor ?? processor })
      : null;
  const failed = setupFailed && !fallbackReady;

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
      {setup.loading && !setup.data && !setup.error ? (
        <p className="bl-muted" role="status">
          Checking Stripe Connect and payout readiness for this barn…
        </p>
      ) : failed ? (
        <>
          <p className="bl-error" role="alert">
            {setup.error || "Stripe Connect and payout readiness couldn't be checked."} This barn's connection isn't assumed from a failed status read.
          </p>
          <div className="bl-actions">
            <button type="button" className="btn btn-primary" onClick={() => void setup.reload()}>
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
