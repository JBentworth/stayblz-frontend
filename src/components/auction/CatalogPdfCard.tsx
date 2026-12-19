import { useEffect, useState } from "react";

export type CatalogFact = { label: string; value: string };

function inlinePdfUnreliable(): boolean {
  if (typeof window === "undefined") return true;
  if (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)) return true;
  return window.matchMedia("(max-width: 900px)").matches;
}

/** Catalog facts plus an open-PDF button. An inline frame is only offered when the browser can actually show it. */
export function CatalogPdfCard({
  url,
  facts,
  kicker = "Catalog page",
}: {
  url: string;
  facts: CatalogFact[];
  kicker?: string;
}) {
  const [preview, setPreview] = useState(false);
  const [failed, setFailed] = useState(false);
  const [canPreview, setCanPreview] = useState(false);

  useEffect(() => {
    setCanPreview(!inlinePdfUnreliable());
    setPreview(false);
    setFailed(false);
  }, [url]);

  const shown = facts.filter((fact) => fact.value.trim());

  return (
    <section className="lc-catalog gx-glass" aria-label={kicker}>
      <p className="sl-kicker">{kicker}</p>
      <a className="lc-catalog-open" href={url} target="_blank" rel="noopener noreferrer">
        Open Catalog Page (PDF)
      </a>
      {shown.length ? (
        <dl className="lc-catalog-facts">
          {shown.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>The catalog page is published as a PDF. Stayblz shows the hip facts that are on file.</p>
      )}
      {canPreview && !failed ? (
        <button type="button" className="lc-star" onClick={() => setPreview((value) => !value)}>
          {preview ? "Hide preview" : "Show preview"}
        </button>
      ) : null}
      {canPreview && preview && !failed ? (
        <iframe
          title="Catalog page preview"
          src={url}
          className="lc-frame"
          onError={() => {
            setFailed(true);
            setPreview(false);
          }}
        />
      ) : null}
      {failed ? <p className="lc-house">The catalog preview did not load. Open the PDF to read the page.</p> : null}
    </section>
  );
}
