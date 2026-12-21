import { useEffect, useState, type Ref } from "react";
import StayblzCrest from "../components/StayblzCrest";

export const BRIEF_STEPS = [
  "Reading race card & stored form…",
  "Analyzing pace, contenders & bloodstock…",
  "Building your race briefing…",
] as const;

export default function StayblzBriefLoader({
  compact = false,
  leaving = false,
  waitRef,
  label,
}: {
  compact?: boolean;
  leaving?: boolean;
  waitRef?: Ref<HTMLDivElement>;
  /** Status line. Omit this to cycle the race-briefing steps. */
  label?: string;
}) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (label) return;
    const timer = window.setInterval(() => setStep((value) => Math.min(value + 1, BRIEF_STEPS.length - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [label]);
  const text = label || (compact ? "Building your race briefing…" : BRIEF_STEPS[step]);
  return (
    <div
      ref={waitRef}
      className={`ai-brief-wait gx-glass${compact ? " is-compact" : ""}${leaving ? " is-leaving" : ""}`}
      role="status"
      aria-live="polite"
    >
      <div className="ai-brief-wait-head">
        <span className="ai-brief-orb" aria-hidden="true">
          <span className="ai-brief-ring" />
          <span className="ai-brief-ring is-glow" />
          <StayblzCrest className="ai-brief-crest" />
        </span>
        <div className="ai-brief-wait-copy">
          <p className="ai-brief-step" key={text}>{text}</p>
          {compact ? null : <span className="ai-brief-shimmer" aria-hidden="true" />}
        </div>
      </div>
      {compact ? null : (
        <div className="ai-brief-skel" aria-hidden="true">
          <div className="ai-brief-skel-card">
            <span />
            <span />
            <span />
          </div>
          <div className="ai-brief-skel-card">
            <span />
            <span />
            <span />
          </div>
        </div>
      )}
    </div>
  );
}
