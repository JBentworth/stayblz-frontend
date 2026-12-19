import { useEffect, useState } from "react";
import { ApiError, apiRaw } from "../../api";
import { CatalogPdfCanvas, CatalogPdfFullscreen, CatalogPdfPinch } from "./CatalogPdfViewer";

export type CatalogFact = { label: string; value: string };

/** Hip catalog page drawn inline from the same-origin one-page PDF. */
export function CatalogPdfCard({
  hipId,
  originalUrl,
  facts,
  kicker = "Catalog page",
}: {
  hipId?: string;
  originalUrl?: string;
  facts: CatalogFact[];
  kicker?: string;
}) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [loading, setLoading] = useState(Boolean(hipId));
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!hipId) {
      setBytes(null);
      setLoading(false);
      setMissing(false);
      setError("");
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setMissing(false);
    setError("");
    setBytes(null);
    setExpanded(false);
    apiRaw(`/api/auction/hips/${encodeURIComponent(hipId)}/catalog-page.pdf`, { signal: controller.signal })
      .then(async (response) => {
        const next = new Uint8Array(await response.arrayBuffer());
        if (!controller.signal.aborted) setBytes(next);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        if (reason instanceof ApiError && reason.status === 404) setMissing(true);
        else setError(reason instanceof Error && reason.message ? reason.message : "This catalog page could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [hipId]);

  const shown = facts.filter((fact) => fact.value.trim());
  const original = (originalUrl ?? "").trim();

  return (
    <section className="lc-catalog gx-glass" aria-label={kicker}>
      <p className="sl-kicker">{kicker}</p>
      {hipId && loading ? <div className="lc-pdf-skel" role="status">Loading catalog page…</div> : null}
      {hipId && missing ? <p>Catalog page not on file yet</p> : null}
      {hipId && error ? <p className="lc-house">{error}</p> : null}
      {bytes ? (
        <div className="lc-pdf-stage">
          <CatalogPdfPinch>
            <CatalogPdfCanvas bytes={bytes} label={kicker} />
          </CatalogPdfPinch>
          <button type="button" className="lc-star" onClick={() => setExpanded(true)}>
            Expand catalog page
          </button>
        </div>
      ) : null}
      {shown.length ? (
        <dl className="lc-catalog-facts">
          {shown.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {original ? (
        <a className="lc-catalog-quiet" href={original} target="_blank" rel="noopener noreferrer">
          Open original PDF
        </a>
      ) : null}
      {expanded && bytes ? <CatalogPdfFullscreen title={kicker} bytes={bytes} onClose={() => setExpanded(false)} /> : null}
    </section>
  );
}
