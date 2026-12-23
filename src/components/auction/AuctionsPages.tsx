import { useCallback, useEffect, useRef, useState } from "react";
import { zoneDateInput } from "../../appTime";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { StayblzLoading } from "../StartupLoader";
import { LightCatalog } from "./LightCatalog";
import { catalogScreensOn, useFeatures } from "../../features/flags";
import LoadNotice from "../load/LoadNotice";
import { MEETINGS_TIMEOUT_MS, useTimedLoad } from "../load/useTimedLoad";
import { auctionApi } from "./api";
import { exampleSales } from "./fixtures";
import { catalogBreed, consignedLabel, saleSpan, textOf, uniqueSales } from "./format";
import { BreedBadge, ExampleNote } from "./parts";
import type { AuctionSale, CatalogBreed, SaleHip } from "./types";
import "./auction.css";

const TABS: { id: CatalogBreed | "unrecorded"; label: string }[] = [
  { id: "thoroughbred", label: "Thoroughbred" },
  { id: "quarter_horse", label: "Quarter Horse" },
  { id: "unrecorded", label: "Breed not recorded" },
];

const WHEN = [
  { id: "all", label: "Any date" },
  { id: "upcoming", label: "Upcoming" },
  { id: "live", label: "Live" },
  { id: "past", label: "Past" },
] as const;

type WhenId = (typeof WHEN)[number]["id"];

/** Today in Utah (app rule), so a sale turns "live"/"past" on Utah's date, not the device's. */
function localIso() {
  return zoneDateInput();
}

function saleWhen(sale: AuctionSale, today = localIso()) {
  if (sale.when === "upcoming" || sale.when === "live" || sale.when === "past") return sale.when;
  const start = sale.start_date ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return null;
  const end = sale.end_date && /^\d{4}-\d{2}-\d{2}$/.test(sale.end_date) ? sale.end_date : start;
  if (today < start) return "upcoming";
  if (today > end) return "past";
  return "live";
}

function dateLabel(sale: AuctionSale) {
  return saleSpan(sale.start_date, sale.end_date);
}

function hasHorses(sale: AuctionSale) {
  return typeof sale.hip_count === "number" && sale.hip_count > 0;
}

function shownSale(sale: AuctionSale) {
  const horses = hasHorses(sale);
  const results = !!sale.results_url;
  const when = saleWhen(sale);
  if (!sale.start_date && !horses && !results) return false;
  if (when === "past" || when == null) return horses || results;
  return true;
}

function byDate(a: AuctionSale, b: AuctionSale, newestFirst: boolean) {
  const as = a.start_date || "";
  const bs = b.start_date || "";
  const dates = newestFirst ? bs.localeCompare(as) : as.localeCompare(bs);
  return dates || textOf(a.name).localeCompare(textOf(b.name));
}

function tabFor(value: string | null, available: Set<string>): CatalogBreed | "unrecorded" {
  if (value === "quarter_horse" || value === "thoroughbred" || value === "unrecorded") {
    if (available.has(value)) return value;
  }
  if (available.has("thoroughbred")) return "thoroughbred";
  if (available.has("quarter_horse")) return "quarter_horse";
  return "unrecorded";
}

function HouseContact({ sale }: { sale: AuctionSale }) {
  const house = sale.houseContact;
  const website = house?.websiteUrl;
  const phone = house?.phone?.replace(/[^\d+]/g, "");
  if (!house && !sale.catalog_url && !sale.results_url) return null;
  return (
    <section className="auc-contact gx-glass" aria-labelledby="auc-house">
      <h2 id="auc-house">Auction house & contact</h2>
      <div className="auc-contact-links">
        {website ? <a className="auc-micro" href={website} target="_blank" rel="noopener noreferrer">Official website</a> : null}
        {sale.catalog_url ? <a className="auc-micro" href={sale.catalog_url} target="_blank" rel="noopener noreferrer">Official catalog</a> : null}
        {sale.results_url ? <a className="auc-micro" href={sale.results_url} target="_blank" rel="noopener noreferrer">Official results</a> : null}
        {house?.consignmentUrl && house.consignmentUrl !== website ? <a className="auc-micro" href={house.consignmentUrl} target="_blank" rel="noopener noreferrer">Entries</a> : null}
        {phone ? <a className="auc-micro" href={`tel:${phone}`}>{house?.phone}</a> : null}
        {house?.email ? <a className="auc-micro" href={`mailto:${house.email}`}>{house.email}</a> : null}
      </div>
      {house?.address ? <p>Sales office: {house.address}</p> : null}
      {house?.mailingAddress ? <p>Mailing address: {house.mailingAddress}</p> : null}
      {house?.fax ? <p>Fax {house.fax}</p> : null}
      {house?.contactNotes ? <p>{house.contactNotes}</p> : null}
    </section>
  );
}

function SaleList({ sales, past = false }: { sales: AuctionSale[]; past?: boolean }) {
  return (
    <ul className="auc-sales">
      {sales.map((sale) => (
        <li key={sale.id}>
          <Link className="auc-sale gx-glass" to={`/auctions/${encodeURIComponent(sale.id)}`}>
            <BreedBadge breed={sale.breed} />
            <p className="auc-kicker">{textOf(sale.house) || "Auction house"}</p>
            <h2>{textOf(sale.name) || "Untitled sale"}</h2>
            <p className="auc-dates">{dateLabel(sale) || "Dates not published yet"}</p>
            {hasHorses(sale) ? <p className="auc-count">{consignedLabel(sale.hip_count)}</p> : past ? null : <p className="auc-count">Consignments TBD</p>}
            {textOf(sale.location) ? <p className="auc-meta">{textOf(sale.location)}</p> : null}
            <span className="auc-open">{past ? "View sale" : "Open sale"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Sales grouped into separate Thoroughbred and Quarter Horse lists. */
export function AuctionsBrowse() {
  const [params, setParams] = useSearchParams();
  const featureFlags = useFeatures();
  const catalogOn = catalogScreensOn(featureFlags);
  const load = useTimedLoad("auctions", (signal) => auctionApi.sales(signal), []);
  const sales = uniqueSales(load.data?.sales ?? []);
  const example = load.data?.example ?? false;

  const [query, setQuery] = useState("");
  const when = (WHEN.some((item) => item.id === params.get("when")) ? params.get("when") : "all") as WhenId;
  const needle = query.trim().toLowerCase();
  const groups = {
    thoroughbred: sales.filter((sale) => catalogBreed(sale.breed) === "thoroughbred"),
    quarter_horse: sales.filter((sale) => catalogBreed(sale.breed) === "quarter_horse"),
    unrecorded: sales.filter((sale) => catalogBreed(sale.breed) == null),
  };
  const available = new Set((Object.keys(groups) as (keyof typeof groups)[]).filter((key) => groups[key].length));
  const allBreeds = !params.get("breed") || params.get("breed") === "all";
  const active = tabFor(params.get("breed"), available);
  const pool = (allBreeds ? sales : groups[active]).filter(shownSale);
  const matched = pool.filter((sale) => {
    if (when === "upcoming" && saleWhen(sale) === "live") return true;
    if (when !== "all" && saleWhen(sale) !== when) return false;
    if (!needle) return true;
    const hay = [sale.name, sale.house, sale.location, sale.country].map((part) => textOf(part).toLowerCase()).join(" ");
    return hay.includes(needle);
  });
  const nextUp = matched.filter((sale) => saleWhen(sale) === "upcoming" || saleWhen(sale) === "live").sort((a, b) => byDate(a, b, false));
  const past = matched.filter((sale) => saleWhen(sale) === "past").sort((a, b) => byDate(a, b, true));

  function choose(next: CatalogBreed | "unrecorded" | "all") {
    const copy = new URLSearchParams(params);
    if (next === "all") copy.delete("breed");
    else copy.set("breed", next);
    setParams(copy, { replace: true });
  }

  function chooseWhen(next: WhenId) {
    const copy = new URLSearchParams(params);
    if (next === "all") copy.delete("when");
    else copy.set("when", next);
    setParams(copy, { replace: true });
  }

  return (
    <div className="auc-page">
      <header className="page-head">
        <p className="eyebrow">Auctions</p>
        <h1>Auctions</h1>
        <p className="sub">Public Thoroughbred and Quarter Horse sales, from each auction house's own calendar.</p>
      </header>
      {catalogOn && (
        <Link className="auc-catalog-entry gx-glass" to="/auction/catalog/built">
          <span className="auc-catalog-entry-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 3h9l5 5v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
              <path d="M14 3v6h6M8 13h8M8 17h6" />
            </svg>
          </span>
          <span className="auc-catalog-entry-copy">
            <strong>Sale catalogs</strong>
            <span>Look up a horse's catalog page by name, sire, or dam.</span>
          </span>
          <span className="auc-catalog-entry-go">
            Open
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </span>
        </Link>
      )}
      {example && (
        <ExampleNote>
          Example sales. These two sales are sample data so the page can be reviewed before auction records are loaded.
        </ExampleNote>
      )}
      <LoadNotice loading={load.loading} error={load.error || load.data?.error || ""} hasData={sales.length > 0} loadingText="Loading auctions…" onRetry={load.retry} />
      {!load.loading && !load.error && sales.length === 0 && (
        <p className="auc-empty">Auction sales will be listed here when a sale is on file.</p>
      )}
      {sales.length > 0 && (
        <>
          <div className="auc-filters">
            {available.size > 1 && (
              <div className="auc-tabs" role="tablist" aria-label="Breed">
                <button type="button" role="tab" aria-selected={allBreeds} className={allBreeds ? "is-active" : undefined} onClick={() => choose("all")}>
                  All
                </button>
                {TABS.filter((tab) => available.has(tab.id)).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    id={`auc-tab-${tab.id}`}
                    aria-selected={!allBreeds && active === tab.id}
                    aria-controls="auc-sale-list"
                    className={active === tab.id ? "is-active" : undefined}
                    onClick={() => choose(tab.id)}
                  >
                    {tab.label}
                    <span>{groups[tab.id].length}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="auc-tabs" role="group" aria-label="When">
              {WHEN.map((item) => (
                <button key={item.id} type="button" aria-pressed={when === item.id} className={when === item.id ? "is-active" : undefined} onClick={() => chooseWhen(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>
            <label className="auc-search">
              <span>Find a sale</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Auction house, sale, or place" />
            </label>
          </div>
          {nextUp.length === 0 && past.length === 0 ? (
            <p className="auc-empty">Nothing on the board for that filter. Try All, or clear the search, and the sales on file will show here.</p>
          ) : (
            <div id="auc-sale-list">
              {(when === "all" || when === "upcoming" || when === "live") && (
                <section aria-labelledby="auc-next">
                  <h2 id="auc-next" className="auc-section">Next up</h2>
                  {nextUp.length === 0 ? <p className="auc-empty">No upcoming sales match that filter.</p> : <SaleList sales={nextUp} />}
                </section>
              )}
              {(when === "all" || when === "past") && (
                <section aria-labelledby="auc-past">
                  <h2 id="auc-past" className="auc-section">Past auctions & results</h2>
                  {past.length === 0 ? <p className="auc-empty">No past sales with results match that filter.</p> : <SaleList sales={past} past />}
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** One sale's hips. Sale detail and hips page 0 paint first; later pages hydrate gently. */
export function SaleHips() {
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
