import StayblzBriefLoader from "../../ai/StayblzBriefLoader";
import { catalogProvenance } from "./saleCatalog";

/** The lookup line. The status text stays stable so a slow page never looks like a blank spinner. */
export function CatalogWait({ slow = false, detail = "" }: { slow?: boolean; detail?: string }) {
  const label = detail || (slow ? "This is taking longer than usual." : "Finding catalog page…");
  return (
    <section className="sc-lookup gx-glass" aria-live="polite">
      <StayblzBriefLoader compact compactLabel="Finding catalog page…" />
      {label !== "Finding catalog page…" ? <p>{label}</p> : null}
    </section>
  );
}

export function CatalogGiveUp({ message, onRetry, officialUrl = "" }: { message: string; onRetry: () => void; officialUrl?: string }) {
  const slow = /taking too long/i.test(message);
  return (
    <section className="sc-lookup gx-glass" role="status">
      <h1>{slow ? "This catalog page is taking too long" : "This catalog page didn't open"}</h1>
      <p>{message || "Stayblz couldn't finish opening it."}</p>
      <button type="button" className="sc-tap" onClick={onRetry}>Try again</button>
      {officialUrl ? (
        <a className="sc-tap is-quiet" href={officialUrl} target="_blank" rel="noreferrer">Official catalog</a>
      ) : null}
    </section>
  );
}

/** How black type and updates are marked. The update sample is an icon, not a text triangle. */
export function CatalogLegend() {
  return (
    <details className="sc-key gx-glass sc-no-print">
      <summary>
        <span>How to read this page</span>
        <span className="sc-chevron" aria-hidden="true" />
      </summary>
      <ul className="sc-legend">
        <li>
          <span className="sc-legend-sample is-caps">Winner</span>
          <span className="sc-legend-label">Stakes winner</span>
        </li>
        <li>
          <span className="sc-legend-sample">Placed</span>
          <span className="sc-legend-label">Stakes placed</span>
        </li>
        <li>
          <span className="sc-legend-sample">[G1]</span>
          <span className="sc-legend-label">Grade 1</span>
        </li>
        <li>
          <span className="sc-legend-sample sc-legend-updated">
            <svg className="sc-legend-mark" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 8h8M8 4.5 11.5 8 8 11.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <s>$100</s> <span className="sc-legend-new">$120</span>
          </span>
          <span className="sc-legend-label">Updated since the sale</span>
        </li>
      </ul>
    </details>
  );
}

/** Sale company, sale, hip, source date, and the official catalog. Omitted parts are skipped. */
export function ProvenanceLine({
  company,
  sale,
  hip,
  sourceDate,
  url,
}: {
  company?: string;
  sale?: string;
  hip?: string;
  sourceDate?: string;
  url?: string;
}) {
  const row = catalogProvenance({ company, sale, hip, sourceDate, url });
  if (!row) return null;
  return (
    <p className="sc-provenance">
      {row.line ? <span>{row.line}</span> : null}
      {row.url ? (
        <a className="sc-hit" href={row.url} target="_blank" rel="noreferrer">Source</a>
      ) : null}
    </p>
  );
}
