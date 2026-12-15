import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useFeatures } from "../../features/flags";
import { catalogUpdatedLabel, loadCatalogByHorse, type StayblzBuiltPage } from "./saleCatalog";
import "./saleCatalog.css";

/** Printed sire and dam block for this horse. Hidden until a page is on file. */
export default function CatalogBlockCard({ horseId }: { horseId: string }) {
  const on = useFeatures().catalogSireDamBlocks;
  const [page, setPage] = useState<StayblzBuiltPage | null>(null);

  useEffect(() => {
    if (!on || !horseId) {
      setPage(null);
      return;
    }
    const controller = new AbortController();
    setPage(null);
    loadCatalogByHorse(horseId, controller.signal)
      .then((found) => {
        if (!controller.signal.aborted) setPage(found);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPage(null);
      });
    return () => controller.abort();
  }, [on, horseId]);

  if (!on || !horseId || !page) return null;
  const found = page.identity === "exact";
  const updated = catalogUpdatedLabel(page.header.source?.fetchedAt);
  const source = page.header.source?.sourceUrl || "";
  return (
    <section className="sc-block-card gx-glass" aria-label={`${page.title} catalog page`}>
      <p className="sc-match">{found ? "Found" : "Suggested"}</p>
      <h2>{page.title}</h2>
      {updated ? <p className="sc-fresh">{updated}</p> : null}
      <Link className="sc-tap sc-open" to="/auction/catalog/built" state={{ built: page }}>Open catalog page</Link>
      {source ? (
        <a className="sc-source-link" href={source} target="_blank" rel="noreferrer">Source</a>
      ) : null}
    </section>
  );
}
