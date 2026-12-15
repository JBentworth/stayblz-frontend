import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { catalogScreensOn, useFeatures } from "../../features/flags";
import { auctionApi } from "./api";
import { horseName, showDate, textOf } from "./format";
import { BlackType, BreedBadge, CatalogFooter, DamProduce, ExampleNote, HorseIdentity, InFoal, MediaLinks, PedigreeTree, ResultBadge } from "./parts";
import { FIXTURE_CATALOG_ID } from "./saleCatalog";
import type { HipDetail } from "./types";
import "./auction.css";

type Load = { hip: HipDetail | null; missing: boolean; error: string; example: boolean };

/** Stayblz Catalog Page: one hip, in Stayblz's own card layout. Photos and video stay as links. */
export default function CatalogPage() {
  const { id = "" } = useParams();
  const catalogOn = catalogScreensOn(useFeatures());
  const [state, setState] = useState<Load>({ hip: null, missing: false, error: "", example: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ hip: null, missing: false, error: "", example: false });
    auctionApi
      .hip(id, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setState({ hip: result.hip, missing: result.missing, error: result.error, example: result.example });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState({ hip: null, missing: false, error: error instanceof Error ? error.message : "This catalog page could not be loaded.", example: false });
      });
    return () => controller.abort();
  }, [id, attempt]);

  if (state.missing && !state.hip) {
    return (
      <div className="auc-page">
        <header className="page-head">
          <p className="eyebrow">Stayblz Catalog Page</p>
          <h1>Hip not found</h1>
          <p className="sub">That hip isn't in the Stayblz catalog.</p>
        </header>
        <Link className="btn btn-primary" to="/auctions">Browse auctions</Link>
      </div>
    );
  }

  if (state.error && !state.hip) {
    return (
      <div className="auc-page">
        <header className="page-head">
          <p className="eyebrow">Stayblz Catalog Page</p>
          <h1>Catalog page</h1>
        </header>
        <p className="form-error" role="alert">
          {state.error}{" "}
          <button type="button" className="btn btn-quiet" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </p>
      </div>
    );
  }

  if (!state.hip) {
    return (
      <div className="auc-page">
        <p className="auc-loading" role="status">Loading catalog page…</p>
      </div>
    );
  }

  const hip = state.hip;
  const name = horseName(hip.horse_name);
  const sale = textOf(hip.sale?.name) || "Sale not recorded";
  const house = textOf(hip.sale?.house);
  const when = showDate(hip.sale?.start_date) || (hip.sale?.year ? String(hip.sale.year) : "");

  return (
    <article className="auc-page">
      <p className="auc-back auc-no-print">
        <Link to={hip.sale?.id ? `/auctions/${encodeURIComponent(hip.sale.id)}` : "/auctions"}>Auctions</Link>
      </p>
      {state.example && (
        <ExampleNote>
          Example catalog page. The names, prices, and links on this page are sample data, not a real auction.
        </ExampleNote>
      )}
      <header className="auc-hero gx-glass">
        <div className="auc-hero-top">
          <p className="eyebrow">Stayblz Catalog Page</p>
          <BreedBadge breed={hip.sale?.breed} />
        </div>
        <p className="auc-hip">Hip <strong>{textOf(hip.hip) || "—"}</strong></p>
        <h1>{name}</h1>
        <p className="auc-sale-line">
          {sale}
          {house ? ` · ${house}` : ""}
          {when ? ` · ${when}` : ""}
        </p>
        <dl className="auc-meta">
          <div>
            <dt>Consignor</dt>
            <dd>{textOf(hip.consignor) || "Not recorded"}</dd>
          </div>
          <div>
            <dt>Barn</dt>
            <dd>{textOf(hip.barn) || "Not recorded"}</dd>
          </div>
        </dl>
        <div className="auc-hero-foot">
          <ResultBadge status={hip.result?.status} price={hip.result?.price} currency={hip.result?.currency} buyer={hip.result?.buyer} />
          {catalogOn && ((hip.catalog_page_id && hip.horse_id) || state.example) ? (
            <Link
              className="btn btn-quiet auc-no-print auc-catalog-link"
              to={
                hip.catalog_page_id && hip.horse_id
                  ? `/auction/catalog/${encodeURIComponent(hip.horse_id)}/${encodeURIComponent(hip.catalog_page_id)}`
                  : `/auction/catalog/fixture/${FIXTURE_CATALOG_ID}`
              }
            >
              Sale catalog
            </Link>
          ) : null}
          <button type="button" className="btn btn-quiet auc-no-print" onClick={() => window.print()}>Print</button>
        </div>
      </header>

      <section className="auc-card gx-glass" aria-labelledby="auc-identity">
        <h2 id="auc-identity">Horse</h2>
        <HorseIdentity hip={hip} />
      </section>

      <section className="auc-card gx-glass" aria-labelledby="auc-pedigree">
        <h2 id="auc-pedigree">Pedigree</h2>
        <p className="auc-lead">Three generations. A blank name stays in the tree so you can see what the page did not receive.</p>
        <PedigreeTree hip={hip} />
      </section>

      {textOf(hip.sire_summary) && (
        <section className="auc-card gx-glass" aria-labelledby="auc-sire">
          <h2 id="auc-sire">Sire summary</h2>
          {textOf(hip.sire_summary).split(/\n+/).filter(Boolean).map((paragraph) => (
            <p key={paragraph} className="auc-prose">{paragraph}</p>
          ))}
        </section>
      )}

      <InFoal hip={hip} />
      <DamProduce hip={hip} />
      <BlackType hip={hip} />

      {(hip.media?.length ?? 0) > 0 && (
        <section className="auc-card gx-glass" aria-labelledby="auc-media">
          <h2 id="auc-media">Media</h2>
          <p className="auc-lead">Links only. Stayblz does not embed or rehost auction photos or video.</p>
          <MediaLinks media={hip.media ?? []} />
        </section>
      )}

      <CatalogFooter hip={hip} />
    </article>
  );
}
