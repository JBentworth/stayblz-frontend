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
  steps = BRIEF_STEPS,
  compactLabel,
}: {
  compact?: boolean;
  leaving?: boolean;
  waitRef?: Ref<HTMLDivElement>;
  steps?: readonly string[];
  compactLabel?: string;
}) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setStep((value) => Math.min(value + 1, steps.length - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [steps.length]);
  const label = compact ? compactLabel || steps[steps.length - 1] || "Building your race briefing…" : steps[step] || BRIEF_STEPS[0];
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
          <p className="ai-brief-step" key={label}>{label}</p>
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
