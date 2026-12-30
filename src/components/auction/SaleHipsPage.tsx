import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { StayblzLoading } from "../StartupLoader";
import { LightCatalog } from "./LightCatalog";
import { useFeatures } from "../../features/flags";
import { MEETINGS_TIMEOUT_MS } from "../load/useTimedLoad";
import { auctionApi } from "./api";
import { exampleSales } from "./fixtures";
import { catalogBreed, consignedLabel, textOf } from "./format";
import { BreedBadge, ExampleNote } from "./parts";
import type { AuctionSale, SaleHip } from "./types";
import { dateLabel, hasHorses, HouseContact, saleWhen } from "./AuctionsPages";
import "./auction.css";

/** One sale's hips. Sale detail and hips page 0 paint first; later pages hydrate gently. */
export default function SaleHipsPage() {
  const { saleId = "" } = useParams();
  const listReadable = useFeatures().auctionListReadable;
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const [sale, setSale] = useState<AuctionSale | null>(null);
  const [hips, setHips] = useState<SaleHip[]>([]);
  const [catalogTotal, setCatalogTotal] = useState<number | null>(null);
  const [catalogComplete, setCatalogComplete] = useState(false);
  const [catalogHydrating, setCatalogHydrating] = useState(false);
  const hipsAbort = useRef<AbortController | null>(null);
  const [example, setExample] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    let saleReady = false;
    let hipsReady = false;
    setLoading(true);
    setError("");
    setSale(null);
    setHips([]);
    setCatalogTotal(null);
    setCatalogComplete(false);
    setCatalogHydrating(false);
    setExample(false);
    hipsAbort.current = controller;

    const markReady = () => {
      if (saleReady && hipsReady) window.clearTimeout(timer);
    };
    const timer = window.setTimeout(() => {
      if (!live || (saleReady && hipsReady)) return;
      setError("This is taking too long to load.");
      setLoading(false);
      if (!hipsReady) controller.abort();
    }, MEETINGS_TIMEOUT_MS);

    const loadSale = async () => {
      try {
        const single = await auctionApi.sale(saleId, controller.signal);
        if (!live || controller.signal.aborted) return;
        if (single) {
          setSale(single);
          saleReady = true;
          markReady();
          return;
        }
        const sales = await auctionApi.sales(controller.signal);
        if (!live || controller.signal.aborted) return;
        const sample = sales.example ? exampleSales.find((item) => item.id === saleId) ?? null : null;
        setSale(sales.sales.find((item) => item.id === saleId) ?? sample);
        if (sales.example) setExample(true);
        saleReady = true;
        markReady();
      } catch (reason) {
        if (!live || controller.signal.aborted) return;
        saleReady = true;
        markReady();
        if (!hipsReady) setError(reason instanceof Error ? reason.message : "This sale could not be loaded.");
      }
    };

    const loadHips = async () => {
      try {
        const list = await auctionApi.saleHipIndex(saleId, controller.signal, (chunk, meta) => {
          if (!live || controller.signal.aborted) return;
          setHips(chunk);
          setCatalogTotal(meta.total);
          setCatalogComplete(meta.done);
          if (chunk.length || meta.done) {
            hipsReady = true;
            setLoading(false);
            markReady();
          }
        });
        if (!live || controller.signal.aborted) return;
        setHips(list.hips);
        setCatalogTotal(list.total);
        setCatalogComplete(list.complete && !list.error);
        if (list.example) setExample(true);
        if (list.error) setError(list.error);
        hipsReady = true;
        setLoading(false);
        markReady();
      } catch (reason) {
        if (!live) return;
        hipsReady = true;
        markReady();
        if (controller.signal.aborted) {
          setError("This is taking too long to load.");
          setLoading(false);
          return;
        }
        setError(reason instanceof Error ? reason.message : "Hips could not be loaded.");
        setLoading(false);
      }
    };

    void loadSale();
    void loadHips();
    return () => {
      live = false;
      window.clearTimeout(timer);
      controller.abort();
      hipsAbort.current = null;
    };
  }, [saleId, attempt]);

  const needCatalog = useCallback((need: number | "all") => {
    const controller = hipsAbort.current;
    if (!controller || controller.signal.aborted) return;
    setCatalogHydrating(true);
    void auctionApi.saleHipIndexEnsure(saleId, need, controller.signal, (chunk, meta) => {
      if (controller.signal.aborted) return;
      setHips(chunk);
      setCatalogTotal(meta.total);
      setCatalogComplete(meta.done);
    }).then((list) => {
      if (controller.signal.aborted) return;
      setHips(list.hips);
      setCatalogTotal(list.total);
      setCatalogComplete(list.complete && !list.error);
      if (list.error) setError(list.error);
    }).catch((reason) => {
      if (controller.signal.aborted) return;
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      setError(reason instanceof Error ? reason.message : "Hips could not be loaded.");
    }).finally(() => {
      if (!controller.signal.aborted) setCatalogHydrating(false);
    });
  }, [saleId]);

  const title = textOf(sale?.name) || "Sale";
  const missing = !loading && !error && !sale && hips.length === 0;

  return (
    <div className={listReadable ? "auc-page is-readable" : "auc-page"}>
      <p className="auc-back">
        <Link to={sale && catalogBreed(sale.breed) ? `/auctions?breed=${catalogBreed(sale.breed)}` : "/auctions"}>All auctions</Link>
      </p>
      <header className="page-head">
        <p className="eyebrow">Sale</p>
        <h1>{missing ? "Sale not found" : title}</h1>
        {sale && (
          <p className="sub">
            <BreedBadge breed={sale.breed} /> {textOf(sale.house) || "Auction house"}
          </p>
        )}
      </header>
      {sale && (
        <article className="auc-sale gx-glass">
          <p className="auc-dates">{dateLabel(sale) || "Dates not published yet"}</p>
          {hasHorses(sale) ? <p className="auc-count">{consignedLabel(sale.hip_count)}</p> : saleWhen(sale) === "past" ? null : <p className="auc-count">Consignments TBD</p>}
          {textOf(sale.location) ? <p>{textOf(sale.location)}</p> : null}
          {!hasHorses(sale) && !sale.results_url && hips.length === 0 && !q && (
            <p>No catalog horses or sale results are on file yet. Stayblz checks this auction house once a day.</p>
          )}
        </article>
      )}
      {example && (
        <ExampleNote>Example hips for this sample sale. Search filters these rows in the browser.</ExampleNote>
      )}
      {missing && <p>That sale isn't in the Stayblz auction list.</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}{" "}
          <button type="button" className="btn btn-quiet" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </p>
      )}
      {loading && hips.length === 0 && (listReadable ? <StayblzLoading label="Loading hips…" /> : <p role="status">Loading hips…</p>)}
      {!missing && (!loading || hips.length > 0) && (
        <LightCatalog
          saleId={sale?.id || saleId}
          saleName={title}
          hips={hips}
          catalogUrl={sale?.catalog_url}
          listedCount={catalogTotal ?? sale?.hip_count}
          catalogComplete={catalogComplete}
          catalogHydrating={catalogHydrating}
          onNeedCatalog={needCatalog}
          initialQuery={q}
          initialHipId={params.get("hip") ?? ""}
          onQueryChange={(next) => {
            setParams((current) => {
              const copy = new URLSearchParams(current);
              if (next.trim()) copy.set("q", next.trim());
              else copy.delete("q");
              copy.delete("page");
              copy.delete("sex");
              return copy;
            }, { replace: true });
          }}
        />
      )}
      {sale && <HouseContact sale={sale} />}
    </div>
  );
}
