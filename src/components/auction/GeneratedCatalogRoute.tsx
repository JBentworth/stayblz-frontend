import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { catalogPageApiPath, loadGeneratedCatalogPage, type GeneratedCatalogAnswer } from "../../horses/generatedCatalog";
import { QUARTER_HORSE_HOUSES, THOROUGHBRED_HOUSES } from "./saleCatalog";
import GeneratedCatalogSheet from "./GeneratedCatalogSheet";
import PrintedCatalogPage from "./PrintedCatalogPage";
import { CatalogWait } from "./CatalogStatus";
import "./saleCatalog.css";

/** Opens a ready generated catalog page. A missing page is a clean no-match, never a broken catalog. */
export default function GeneratedCatalogRoute() {
  const { horseId = "" } = useParams();
  const [params] = useSearchParams();
  const racing = params.get("racing") === "1";
  const from = params.get("from") || "/";
  const [answer, setAnswer] = useState<GeneratedCatalogAnswer | null | undefined>(undefined);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setAnswer(undefined);
    setError("");
    loadGeneratedCatalogPage(catalogPageApiPath(horseId, racing), controller.signal)
      .then((found) => {
        if (!controller.signal.aborted) setAnswer(found);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Catalog page is not ready.");
      });
    return () => controller.abort();
  }, [horseId, racing]);

  if (answer === undefined && !error) {
    return (
      <div className="sc-page sc-built-page">
        <CatalogWait detail="Opening this catalog page." />
      </div>
    );
  }

  if (!answer) {
    return (
      <div className="sc-page sc-built-page">
        <section className="sc-lookup gx-glass">
          <h1>No catalog page found</h1>
          <p>Stayblz does not have a ready catalog page for this horse. These open the sale company's site.</p>
          <div className="sc-find-links is-catalogs">
            {[...THOROUGHBRED_HOUSES, ...QUARTER_HORSE_HOUSES].map((sale) => (
              <a key={sale.name} className="sc-tap is-quiet" href={sale.href} target="_blank" rel="noreferrer">{sale.name}</a>
            ))}
          </div>
          <Link className="sc-tap" to={from}>Back</Link>
        </section>
      </div>
    );
  }

  const printed = answer.page.kind === "official_recreation";
  return (
    <div className={`sc-page sc-built-page${printed ? " sc-catalog-compare" : ""}`}>
      <GeneratedCatalogSheet page={answer.page} example={answer.example} />
      {printed ? <PrintedCatalogPage page={answer.page} example={answer.example} /> : null}
    </div>
  );
}
