import { AI_INCLUDED_RUNS, AI_OVERAGE, type AiStatus, type AiUsage } from "./contract";

export default function UsageMeter({
  status,
  usage,
  usageState,
  compact = false,
}: {
  status: AiStatus;
  usage: AiUsage | null;
  usageState: "idle" | "loading" | "ready" | "unreported";
  compact?: boolean;
}) {
  const included = usage?.included ?? status.includedRuns ?? AI_INCLUDED_RUNS;
  const used = usage?.used ?? null;
  const remaining = usage?.remaining ?? (used != null ? Math.max(0, included - used) : null);
  const remainingLabel = remaining != null ? `${remaining} included runs left` : null;
  const overage = usage?.overage ?? null;

  return (
    <section className={`ai-card gx-glass ai-usage${compact ? " is-compactable" : ""}`} aria-labelledby="ai-usage-title">
      {compact ? (
        <p className="ai-usage-line">
          {used != null
            ? `${used} / ${included} runs used this cycle${remainingLabel ? ` · ${remainingLabel}` : ""}`
            : remainingLabel || "Runs used this cycle haven't been reported."}
        </p>
      ) : null}
      <div className="ai-usage-detail">
      <p className="ai-micro">{usage?.cycle || "This cycle"}</p>
      <h2 id="ai-usage-title" className="ai-meter">
        {used != null ? (
          <>
            <span className="ai-num">{used}</span>
            {" / "}
            <span className="ai-num">{included}</span>
            {" runs used this cycle"}
          </>
        ) : (
          "Runs used this cycle haven't been reported."
        )}
      </h2>
      <p className="ai-copy">
        {status.complimentary
          ? `${included} included runs this cycle.`
          : `${included} included runs, then ${status.overageLabel || AI_OVERAGE} a run.`}
      </p>
      {usageState === "loading" ? <p className="ai-status" role="status">Checking usage…</p> : null}
      {usageState === "unreported" ? <p className="ai-status">Usage hasn't been reported for this cycle.</p> : null}
      {remainingLabel ? <p className="ai-num">{remainingLabel}</p> : null}
      {overage != null ? (
        <p className="ai-num">
          {overage} overage {overage === 1 ? "run" : "runs"}
          {status.complimentary ? "" : ` · ${status.overageLabel || AI_OVERAGE}/run`}
        </p>
      ) : null}
      {usage && usage.features.length ? (
        <ul className="ai-breakdown">
          {usage.features.map((feature) => (
            <li key={feature.id}>
              <span>{feature.label}</span>
              <span className="ai-num">{feature.runs}</span>
            </li>
          ))}
        </ul>
      ) : usage ? (
        <p className="ai-status">No per-feature usage has been reported.</p>
      ) : null}
      </div>
    </section>
  );
}
