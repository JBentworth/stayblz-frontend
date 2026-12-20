import { Link } from "react-router-dom";
import StayblzAiIcon from "../../ai/StayblzAiIcon";
import MissingChips from "../../ai/MissingChips";
import { HIP_ANALYSIS_SECTIONS, type HipAnalysisResult } from "./hipAnalysis";
import "../../ai/ai.css";

function SectionBody({ body }: { body: string }) {
  if (!body) return <p className="ai-status">Not on this draft.</p>;
  const lines = body.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  if (lines.length > 1) {
    return (
      <ul className="lc-hip-ai-points">
        {lines.map((line) => (
          <li key={line}>{line.replace(/^[-*•]\s*/, "")}</li>
        ))}
      </ul>
    );
  }
  return <p className="ai-copy">{body}</p>;
}

export function HipAnalysisPanel({
  busy,
  error,
  pending,
  locked,
  result,
  onRetry,
}: {
  busy: boolean;
  error: string;
  pending: string;
  locked: boolean;
  result: HipAnalysisResult | null;
  onRetry: () => void;
}) {
  return (
    <section className="lc-hip-ai gx-glass" aria-live="polite" aria-label="Hip analysis">
      <div className="lc-hip-ai-head">
        <StayblzAiIcon size={28} />
        <div>
          <p className="ai-micro">Stayblz AI</p>
          <h3>Hip analysis</h3>
        </div>
        <span className="ai-pill">Not checked</span>
      </div>
      {locked ? (
        <p className="ai-copy">
          Stayblz AI needs an agreement before it can read this hip.{" "}
          <Link to="/ai">Open Stayblz AI</Link>
        </p>
      ) : null}
      {busy ? <p className="ai-status" role="status">Reading the catalog page…</p> : null}
      {error ? (
        <p className="ai-alert" role="alert">
          {error}{" "}
          <button type="button" className="lc-hip-ai-retry" onClick={onRetry}>
            Try again
          </button>
        </p>
      ) : null}
      {pending ? <p className="ai-status" role="status">{pending}</p> : null}
      {result ? (
        <div className="lc-hip-ai-grid">
          {HIP_ANALYSIS_SECTIONS.map((section) => {
            if (section.key === "estimatedValue") {
              return (
                <article key={section.key} className="lc-hip-ai-card is-value">
                  <p className="ai-micro">{section.label}</p>
                  <p className="ai-micro lc-hip-ai-estimate-label">AI estimate</p>
                  <p className="lc-hip-ai-estimate">{result.estimatedValue || "No estimate on this draft."}</p>
                  {result.estimatedValueWhy.length ? (
                    <ul className="lc-hip-ai-points">
                      {result.estimatedValueWhy.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  ) : result.estimatedValue ? null : (
                    <p className="ai-status">The draft did not say why.</p>
                  )}
                </article>
              );
            }
            const body =
              section.key === "pedigreePageRundown"
                ? result.pedigreePageRundown
                : section.key === "raceRecord"
                  ? result.raceRecord
                  : section.key === "sireAndFee"
                    ? result.sireAndFee
                    : result.dams;
            return (
              <article key={section.key} className="lc-hip-ai-card">
                <p className="ai-micro">{section.label}</p>
                <SectionBody body={body} />
              </article>
            );
          })}
        </div>
      ) : null}
      {result ? <MissingChips items={result.warnings} /> : null}
    </section>
  );
}
