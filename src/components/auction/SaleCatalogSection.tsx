import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { catalogScreensOn, useFeatures } from "../../features/flags";
import { catalogPageReady, generatedCatalogPath } from "../../horses/generatedCatalog";
import { showDate } from "./format";
import { ResultBadge } from "./parts";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";
import {
  confirmedCatalogSuggestion,
  loadHorseCatalog,
  type CatalogSuggestion,
  type SaleCatalogPage,
} from "./saleCatalog";
import "./saleCatalog.css";

type CatalogState = { pages: SaleCatalogPage[]; suggested: CatalogSuggestion[] };

/** Sale catalog on a horse profile. Shown only after the server stored a confirmed page. */
export default function SaleCatalogSection({
  horseId,
  catalogPage,
  racing = false,
}: {
  horseId: string;
  horseName?: string;
  sire?: string;
  dam?: string;
  year?: string;
  breed?: string;
  mine?: boolean;
  catalogPage?: unknown;
  racing?: boolean;
}) {
  const flags = useFeatures();
  const generated = flags.generatedCatalogPages;
  const on = catalogScreensOn(flags) || generated;
  const [state, setState] = useState<CatalogState | null>(null);

  useEffect(() => {
    if (!on || generated) {
      setState(null);
      return;
    }
    const controller = new AbortController();
    setState(null);
    loadHorseCatalog(horseId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setState({ pages: result.pages, suggested: result.suggested });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ pages: [], suggested: [] });
      });
    return () => controller.abort();
  }, [horseId, on, generated]);

  if (generated) {
    if (!catalogPageReady(catalogPage)) return null;
    return (
      <section className="sc-catalog-block cm-card gx-glass" id="sale-catalog-lookup" aria-labelledby="sc-section-title">
        <div className="sc-section-head">
          <h2 id="sc-section-title" className="rc-section-title">Sale catalog</h2>
        </div>
        <Link className="sc-tap sc-open" to={generatedCatalogPath(horseId, `/community/horses/${horseId}`, racing)}>View catalog page</Link>
      </section>
    );
  }

  if (!on || !state) return null;
  const pages = Array.isArray(state.pages) ? state.pages : [];
  const confirmed = (Array.isArray(state.suggested) ? state.suggested : []).filter(confirmedCatalogSuggestion);
  if (!pages.length && !confirmed.length) return null;

  return (
    <section className="sc-catalog-block cm-card gx-glass" id="sale-catalog-lookup" aria-labelledby="sc-section-title">
      <div className="sc-section-head">
        <h2 id="sc-section-title" className="rc-section-title">Sale catalog</h2>
        <p>Newest sale first. Each card opens the catalog page.</p>
      </div>
      <ul className="sc-cards">
        {confirmed.map((item) => (
          <li key={item.id || item.officialCatalogUrl}>
            <ConfirmedCard horseId={horseId} item={item} />
          </li>
        ))}
        {pages.map((page) => {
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

function ConfirmedCard({ horseId, item }: { horseId: string; item: CatalogSuggestion }) {
  const hipId = item.id;
  const open = hipId ? `/auction/catalog/hip/${encodeURIComponent(hipId)}?horse=${encodeURIComponent(horseId)}` : "";
  return (
    <article className="sc-suggest sc-match-card gx-glass" data-match="linked">
      <p className="sc-match-kicker">Sale catalog</p>
      <p className="sc-suggest-sale">{item.saleName}</p>
      <p className="sc-hip-badge">Hip {item.hip}</p>
      <HorsePedigreeLine horse={item} />
      {item.year ? <p className="sc-suggest-year">Foaled {item.year}</p> : null}
      {open ? (
        <Link className="sc-tap sc-open" to={open}>Open catalog page</Link>
      ) : item.officialCatalogUrl ? (
        <a className="sc-tap sc-open" href={item.officialCatalogUrl} target="_blank" rel="noreferrer">Open catalog page</a>
      ) : null}
      {item.officialCatalogUrl ? (
        <a className="sc-source-link" href={item.officialCatalogUrl} target="_blank" rel="noreferrer">Source</a>
      ) : null}
    </article>
  );
}
