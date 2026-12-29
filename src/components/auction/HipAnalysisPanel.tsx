import { useState } from "react";
import { Link } from "react-router-dom";
import StayblzAiIcon from "../../ai/StayblzAiIcon";
import StayblzBriefLoader from "../../ai/StayblzBriefLoader";
import MissingChips from "../../ai/MissingChips";
import { HIP_ANALYSIS_SECTIONS, type HipAnalysisResult, type HipSaleHistoryRow } from "./hipAnalysis";
import "../../ai/ai.css";

const HIP_LOAD_STEPS = [
  "Reading the catalog page…",
  "Checking family sales and stallion fees…",
  "Writing the hip analysis…",
] as const;

function notFound(body: string) {
  return /not found\.?$/i.test(body.trim()) || /not sourced\.?$/i.test(body.trim());
}

function SectionBody({ body }: { body: string }) {
  if (!body) return <p className="lc-hip-ai-missing">Not found.</p>;
  if (notFound(body)) return <p className="lc-hip-ai-missing">{body}</p>;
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

function FamilySalesTable({ rows }: { rows: HipSaleHistoryRow[] }) {
  const [open, setOpen] = useState(false);
  const visible = open ? rows : rows.slice(0, 5);
  return (
    <>
      <div className="lc-hip-ai-table-wrap">
        <table className="lc-hip-ai-table">
          <thead>
            <tr>
              <th>Horse</th>
              <th className="lc-hip-ai-relation">Relation</th>
              <th>Sale</th>
              <th>Year</th>
              <th>Price</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={`${row.horse}-${row.sale}-${row.year}-${row.price}`}>
                <td className="lc-hip-ai-horse" data-label="Horse">
                  <span className="lc-hip-ai-horse-name">{row.horse}</span>
                  {row.sourced ? null : <span className="lc-hip-ai-unsourced"> Unsourced</span>}
                </td>
                <td className="lc-hip-ai-relation" data-label="Relation">{row.relation}</td>
                <td className="lc-hip-ai-sale" data-label="Sale">{row.sale}</td>
                <td className="lc-hip-ai-year" data-label="Year">{row.year || "—"}</td>
                <td className="lc-hip-ai-price" data-label="Price">{row.price}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 5 ? (
        <button type="button" className="lc-hip-ai-more" onClick={() => setOpen((value) => !value)}>
          {open ? "Show fewer" : "Show all"}
        </button>
      ) : null}
    </>
  );
}

function unsourced(result: HipAnalysisResult, label: string, sourced: boolean) {
  if (!result.gemini) return false;
  if (!sourced) return true;
  return result.unsourced.some((item) => item.toLowerCase().includes(label.toLowerCase()));
}

export function HipAnalysisPanel({
  busy,
  error,
  pending,
  locked,
  result,
  geminiUi = false,
  onRetry,
}: {
  busy: boolean;
  error: string;
  pending: string;
  locked: boolean;
  result: HipAnalysisResult | null;
  geminiUi?: boolean;
  onRetry: () => void;
}) {
  const showGemini = geminiUi || Boolean(result?.gemini);
  return (
    <section className="lc-hip-ai gx-glass" aria-live="polite" aria-label="Hip analysis">
      <div className="lc-hip-ai-head">
        <StayblzAiIcon size={28} />
        <div>
          <p className="ai-micro">Stayblz AI</p>
          <h3>Hip analysis</h3>
        </div>
        {showGemini ? null : <span className="ai-pill">Not checked</span>}
      </div>
      {locked ? (
        <p className="ai-copy">
          Stayblz AI needs an agreement before it can read this hip.{" "}
          <Link to="/billing?stayblzAi=1">Open billing</Link>
        </p>
      ) : null}
      {busy && showGemini && !result ? (
        <StayblzBriefLoader compact steps={HIP_LOAD_STEPS} compactLabel="Reading the catalog page…" />
      ) : null}
      {busy && showGemini && result?.jobStatus === "running" ? (
        <StayblzBriefLoader compact steps={HIP_LOAD_STEPS} compactLabel="Filling in the researched sections…" />
      ) : null}
      {busy && !showGemini ? <p className="ai-status" role="status">Reading the catalog page…</p> : null}
      {error ? (
        <p className="ai-alert" role="alert">
          {error}{" "}
          <button type="button" className="lc-hip-ai-retry" onClick={onRetry}>
            Try again
          </button>
        </p>
      ) : null}
      {pending ? <p className="ai-status" role="status">{pending}</p> : null}
      {result?.tryLater ? <p className="ai-status" role="status">{result.tryLater}</p> : null}
      {result ? (
        <div className="lc-hip-ai-grid">
          {HIP_ANALYSIS_SECTIONS.map((section) => {
            if (section.key === "estimatedValue") {
              const pendingValue = result.pendingSections.includes("estimatedValue");
              const headline = result.estimatedValue || (pendingValue ? "" : "No estimate on this draft.");
              return (
                <article key={section.key} className="lc-hip-ai-card is-value">
                  <p className="ai-micro">{section.label}</p>
                  {pendingValue ? <StayblzBriefLoader compact steps={HIP_LOAD_STEPS} compactLabel="Researching value…" /> : null}
                  <p className="ai-micro lc-hip-ai-estimate-label">AI estimate</p>
                  <p className="lc-hip-ai-estimate">{headline}</p>
                  {result.estimatedValueConfidence ? (
                    <p className="lc-hip-ai-confidence">Confidence: {result.estimatedValueConfidence}</p>
                  ) : null}
                  {unsourced(result, "Estimated value", result.valueSourced) ? (
                    <p className="lc-hip-ai-unsourced">Unsourced estimate</p>
                  ) : null}
                  {result.estimatedValueWhy.length ? (
                    <ul className="lc-hip-ai-points">
                      {result.estimatedValueWhy.slice(0, 4).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  ) : result.estimatedValue ? null : (
                    <p className="lc-hip-ai-missing">The draft did not say why.</p>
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
            const sourced =
              section.key === "pedigreePageRundown"
                ? result.pedigreeSourced
                : section.key === "raceRecord"
                  ? result.raceRecordSourced
                  : section.key === "sireAndFee"
                    ? result.sireSourced
                    : result.damsSourced;
            const pendingKey = section.key === "raceRecord" ? "raceRecord" : section.key === "dams" ? "dams" : "";
            const sectionPending = Boolean(pendingKey && result.pendingSections.includes(pendingKey));
            return (
              <article key={section.key} className="lc-hip-ai-card">
                <p className="ai-micro">{section.label}</p>
                {sectionPending ? <StayblzBriefLoader compact steps={HIP_LOAD_STEPS} compactLabel="Researching this section…" /> : null}
                {unsourced(result, section.label, sourced) ? <p className="lc-hip-ai-unsourced">Unsourced</p> : null}
                {body || !sectionPending ? <SectionBody body={body} /> : null}
              </article>
            );
          })}
          {showGemini ? (
            <article className="lc-hip-ai-card is-sales">
              <p className="ai-micro">Family sales history</p>
              {result.pendingSections.includes("familySales") ? (
                <StayblzBriefLoader compact steps={HIP_LOAD_STEPS} compactLabel="Researching family sales…" />
              ) : null}
              {result.familySalesHistory.length ? (
                <FamilySalesTable rows={result.familySalesHistory} />
              ) : result.pendingSections.includes("familySales") ? null : (
                <p className="lc-hip-ai-missing">No family sales were found.</p>
              )}
            </article>
          ) : null}
        </div>
      ) : null}
      {result && showGemini && result.sources.length ? (
        <p className="lc-hip-ai-sources">
          Sources:{" "}
          {result.sources.map((source, index) => (
            <span key={source.url}>
              {index ? " · " : ""}
              <a href={source.url} target="_blank" rel="noopener noreferrer">
                {source.label}
              </a>
            </span>
          ))}
        </p>
      ) : null}
      {result ? <MissingChips items={result.warnings} /> : null}
    </section>
  );
}
