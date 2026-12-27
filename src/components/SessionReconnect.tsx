import { useEffect } from "react";
import StayblzCrest from "./StayblzCrest";
import "./status/status.css";

const AUTO_RETRY_MS = 3_000;

/**
 * Shown when this device was signed in and the startup session check failed for a transient
 * server or network error. A real 401 still goes to the log in page.
 */
export default function SessionReconnect({
  retrying,
  onRetry,
  onDifferentAccount,
}: {
  retrying: boolean;
  onRetry: () => void;
  onDifferentAccount: () => void;
}) {
  useEffect(() => {
    if (retrying) return;
    const timer = window.setTimeout(() => onRetry(), AUTO_RETRY_MS);
    return () => window.clearTimeout(timer);
  }, [retrying, onRetry]);

  return (
    <div className="sb-startup" role="status" aria-live="polite" aria-label="Reconnecting to Stayblz">
      <div className="sb-startup-content">
        <div className="sb-startup-mark">
          <StayblzCrest />
        </div>
        <strong className="sb-startup-name">
          STAYBLZ<span>.</span>
        </strong>
        <span className="sb-startup-ledger">THE RACING LEDGER</span>
        <div className="sb-startup-line" aria-hidden="true" />
        <h1 className="sb-reconnect-title">Stayblz is briefly unavailable</h1>
        <p className="sb-startup-message">
          {retrying ? "Reconnecting to Stayblz…" : "Your sign-in is still on this device. We'll keep trying."}
        </p>
        <button className="sb-startup-retry" type="button" onClick={onRetry} disabled={retrying}>
          Retry
        </button>
        <button className="sb-startup-switch" type="button" onClick={onDifferentAccount}>
          Sign in with a different account
        </button>
      </div>
    </div>
  );
}
