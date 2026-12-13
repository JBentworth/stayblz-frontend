import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { showDate } from "./format";
import { ExampleNote, ResultBadge } from "./parts";
import { loadCatalogPages, type SaleCatalogPage } from "./saleCatalog";
import "./saleCatalog.css";

/** One card per sale catalog, newest first. Hidden when this horse has none. */
export default function SaleCatalogSection({ horseId }: { horseId: string }) {
  const [state, setState] = useState<{ pages: SaleCatalogPage[]; example: boolean } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setState(null);
    loadCatalogPages(horseId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setState(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ pages: [], example: false });
      });
    return () => controller.abort();
  }, [horseId]);

  if (!state || state.pages.length === 0) return null;

  return (
    <section className="sc-section gx-glass" aria-labelledby="sc-section-title">
      <div className="sc-section-head">
        <h2 id="sc-section-title">Sale catalog</h2>
        <p>Newest sale first. Each card opens the catalog page.</p>
      </div>
      {state.example && (
        <ExampleNote>
          Fixture catalog page. The sale service returned no catalog for this horse, so this sample shows the section. It is not this horse's sale.
        </ExampleNote>
      )}
      <ul className="sc-cards">
        {state.pages.map((page) => {
          const when = showDate(page.saleDate);
          return (
            <li key={page.id}>
              <Link className="sc-card" to={`/auction/catalog/${encodeURIComponent(horseId)}/${encodeURIComponent(page.id)}`}>
                <span className="sc-card-hip">Hip {page.hip}</span>
                <strong>{page.title}</strong>
                <span>{page.saleName}{when ? ` · ${when}` : ""}</span>
                <span>{page.consignor}</span>
                <ResultBadge status={page.result?.status} price={page.result?.price} currency={page.result?.currency} buyer={page.result?.buyer} />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
