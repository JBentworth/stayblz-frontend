import { catalogProvenance } from "./saleCatalog";

/** The lookup line. The status text stays stable so a slow page never looks like a blank spinner. */
export function CatalogWait({ slow = false, detail = "" }: { slow?: boolean; detail?: string }) {
  return (
    <section className="sc-lookup gx-glass" aria-live="polite">
      <p className="sc-lookup-status" role="status">Finding catalog page…</p>
      <p>{detail || (slow ? "This is taking longer than usual." : "This usually takes a few seconds.")}</p>
    </section>
  );
}

export function CatalogGiveUp({ message, onRetry }: { message: string; onRetry: () => void }) {
  const slow = /taking too long/i.test(message);
  return (
    <section className="sc-lookup gx-glass" role="alert">
      <h1>{slow ? "This catalog page is taking too long" : "This catalog page didn't open"}</h1>
      <p>{message || "Stayblz couldn't finish opening it."}</p>
      <button type="button" className="sc-tap" onClick={onRetry}>Try again</button>
    </section>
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
        <a href={row.url} target="_blank" rel="noreferrer">Official catalog</a>
      ) : null}
    </p>
  );
}
