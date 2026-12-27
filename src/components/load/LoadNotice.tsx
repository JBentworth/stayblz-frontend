import { useEffect, useState } from "react";
import "./loadState.css";

/** Loading text, or a glass error with Try again. Last-good data stays on the page beside a failed refresh. */
export default function LoadNotice({
  loading,
  error,
  hasData,
  loadingText,
  onRetry,
  slowAfterMs,
  slowText,
}: {
  loading: boolean;
  error: string;
  hasData: boolean;
  loadingText: string;
  onRetry: () => void;
  /** When set, offer an immediate Retry button if loading without data lasts this long. */
  slowAfterMs?: number;
  slowText?: string;
}) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!loading || hasData || !slowAfterMs || slowAfterMs <= 0) {
      setSlow(false);
      return;
    }
    setSlow(false);
    const timer = window.setTimeout(() => setSlow(true), slowAfterMs);
    return () => window.clearTimeout(timer);
  }, [loading, hasData, slowAfterMs]);

  if (loading && !hasData) {
    if (slow) {
      return (
        <div className="gx-load gx-glass" role="status">
          <p>{slowText || loadingText}</p>
          <button
            type="button"
            className="gx-load-retry"
            onClick={() => {
              setSlow(false);
              onRetry();
            }}
          >
            Retry
          </button>
        </div>
      );
    }
    return <p className="gx-load-wait" role="status">{loadingText}</p>;
  }
  if (!error) return null;
  return (
    <div className={`gx-load gx-glass${hasData ? " is-stale" : ""}`} role="alert">
      <p>{error}</p>
      <button type="button" className="gx-load-retry" onClick={onRetry}>Try again</button>
    </div>
  );
}
