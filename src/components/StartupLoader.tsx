import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

/**
 * First-load screen, shown only while Stayblz checks the sign-in on this device. It normally lasts well under
 * a second, so it says almost nothing. If the answer is late it says so plainly and offers the status page,
 * which tells whether it's this device's internet or Stayblz.
 */
export default function StartupLoader() {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const timers = [
      window.setTimeout(() => setStage(1), 6000),
      window.setTimeout(() => setStage(2), 20000),
    ];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);
  return (
    <div className="sb-startup" role="status" aria-live="polite" aria-label="Loading Stayblz">
      <div className="sb-startup-content">
        <div className="sb-startup-mark">
          {/* The ink crest (same as the header logo), coloured by the theme. */}
          <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <path d="M24 3 42 10v15c0 10-10 17-18 20C16 42 6 35 6 25V10L24 3Z" stroke="currentColor" strokeWidth="1.4" />
            <path d="M15 34c1-8 6-9 8-14l-7 3-2-3 8-7 1-5 5 5c7 4 9 12 8 21H15Z" fill="currentColor" />
            <path d="m25 14 5 4-4 3M13 38h23" stroke="#142820" strokeWidth="1.5" />
            <circle cx="24.5" cy="16.5" r="1" fill="#142820" />
          </svg>
        </div>
        <strong className="sb-startup-name">
          STAYBLZ<span>.</span>
        </strong>
        <span className="sb-startup-ledger">THE RACING LEDGER</span>
        <div className="sb-startup-line" aria-hidden="true" />
        <p className="sb-startup-message">
          {stage === 0
            ? "Opening Stayblz…"
            : stage === 1
              ? "Still connecting. This is taking longer than usual."
              : "We're having trouble reaching Stayblz. Check your internet connection; we'll keep trying."}
        </p>
        {stage > 0 && (
          <Link className="sb-startup-status" to="/status">
            Is it my internet or Stayblz?
          </Link>
        )}
      </div>
    </div>
  );
}
