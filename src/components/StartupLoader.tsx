import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import StayblzCrest from "./StayblzCrest";
import { Runner } from "../design/Runner";

/**
 * Something inside an open page is still loading: the runner beside the words, in place. It used to borrow the
 * first-load screen's full-window cover, so a small wait (Alert settings, a catalog card) blanked the whole page.
 */
export function StayblzLoading({ label }: { label: string }) {
  return (
    <div className="sb-startup is-inline" role="status" aria-live="polite" aria-label={label}>
      <div className="sb-startup-content">
        <div className="sb-startup-mark">
          <Runner />
        </div>
        <p className="sb-startup-message">{label}</p>
      </div>
    </div>
  );
}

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
          <StayblzCrest />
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
