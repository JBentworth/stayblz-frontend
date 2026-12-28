import { useEffect, useRef, useState } from "react";
import { ApiError, apiRaw } from "../../api";
import { catalogPageNumberFrom } from "./catalogPageText";
import { StayblzLoading } from "../StartupLoader";
import { CatalogPdfFullscreen, CatalogPdfReader } from "./CatalogPdfViewer";

export type CatalogFact = { label: string; value: string };

export type CatalogPageReady = {
  text: string;
  pageNumber: string;
  bytes: Uint8Array | null;
};

/** Hip catalog page drawn inline from the same-origin one-page PDF. */
export function CatalogPdfCard({
  hipId,
  originalUrl,
  facts,
  kicker = "Catalog page",
  hideFacts = false,
  hideOriginal = false,
  fitPage = false,
  onCatalogReady,
}: {
  hipId?: string;
  originalUrl?: string;
  facts: CatalogFact[];
  kicker?: string;
  hideFacts?: boolean;
  hideOriginal?: boolean;
  fitPage?: boolean;
  onCatalogReady?: (info: CatalogPageReady) => void;
}) {
  const [compact, setCompact] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pageNumber, setPageNumber] = useState("");
  const [loading, setLoading] = useState(Boolean(hipId));
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const readyRef = useRef(onCatalogReady);
  readyRef.current = onCatalogReady;

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1023px)");
    const sync = () => setCompact(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!hipId) {
      setBytes(null);
      setPageNumber("");
      setLoading(false);
      setMissing(false);
      setError("");
      readyRef.current?.({ text: "", pageNumber: "", bytes: null });
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setMissing(false);
    setError("");
    setBytes(null);
    setPageNumber("");
    setExpanded(false);
    readyRef.current?.({ text: "", pageNumber: "", bytes: null });
    apiRaw(`/api/auction/hips/${encodeURIComponent(hipId)}/catalog-page.pdf`, { signal: controller.signal })
      .then(async (response) => {
        const next = new Uint8Array(await response.arrayBuffer());
        const number = catalogPageNumberFrom(response.headers.get("X-Catalog-Page"));
        if (!controller.signal.aborted) {
          setBytes(next);
          setPageNumber(number);
          readyRef.current?.({ text: "", pageNumber: number, bytes: next });
        }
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

  const shown = hideFacts ? [] : facts.filter((fact) => fact.value.trim());
  const original = hideOriginal ? "" : (originalUrl ?? "").trim();

  return (
    <section className="lc-catalog gx-glass" aria-label={kicker}>
      <p className="sl-kicker">{kicker}</p>
      {hipId && loading ? <StayblzLoading label="Loading catalog page…" /> : null}
      {hipId && missing ? <p>Catalog page not on file yet</p> : null}
      {hipId && error ? <p className="lc-house">{error}</p> : null}
      {bytes ? (
        <div className="lc-pdf-stage">
          <CatalogPdfReader
            bytes={bytes}
            label={kicker}
            fitPage={fitPage}
            zoomOpensExpand={fitPage && compact}
            onExpand={() => setExpanded(true)}
            onText={(text) => readyRef.current?.({ text, pageNumber, bytes })}
          />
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
