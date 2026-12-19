import { useEffect, useState } from "react";
import { zoneDateInput } from "../../appTime";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../../auth";
import { useWorkspace } from "../../workspace";
import { LightCatalog } from "./LightCatalog";
import { ShortlistWizard } from "./ShortlistWizard";
import { dollars, shortlistApi, type WorkbookSummary } from "./shortlistApi";
import "./shortlist.css";
import { catalogScreensOn, useFeatures } from "../../features/flags";
import LoadNotice from "../load/LoadNotice";
import { runTimed, useTimedLoad } from "../load/useTimedLoad";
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

const PREVIEW_TABS = [
  {
    id: "shortlist",
    label: "Shortlist",
    heads: ["Hip", "Horse", "Sire", "Dam"],
    rows: [
      ["12", "Example Star", "Example Sire", "Example Dam"],
      ["18", "Example Moon", "Example Sire", "Example Moon Dam"],
      ["41", "Example Jet", "Example Dash", "Example Melody"],
    ],
  },
  {
    id: "session",
    label: "By Session",
    heads: ["Session", "Hip", "Horse", "Sire"],
    rows: [
      ["Book 1", "12", "Example Star", "Example Sire"],
      ["Book 1", "18", "Example Moon", "Example Sire"],
      ["Book 2", "41", "Example Jet", "Example Dash"],
    ],
  },
  {
    id: "notes",
    label: "Ring Notes",
    heads: ["Hip", "Horse", "Note"],
    rows: [
      ["12", "Example Star", "Watch the walk. Your cap goes here."],
      ["18", "Example Moon", "Full sister on the page. Note stays yours."],
      ["41", "Example Jet", "Book 2. No price is filled in."],
    ],
  },
] as const;

function ShortlistDemo({ signedIn, onBuild, loginTo }: { signedIn: boolean; onBuild: () => void; loginTo: string }) {
  const [tab, setTab] = useState<(typeof PREVIEW_TABS)[number]["id"]>("shortlist");
  const current = PREVIEW_TABS.find((item) => item.id === tab) ?? PREVIEW_TABS[0];
  return (
    <section className="sl-demo gx-glass" aria-labelledby="sl-demo-title">
      <p className="sl-kicker">Sale-Day Shortlist · $49</p>
      <h2 id="sl-demo-title">A workbook for the sales ring</h2>
      <p>Pick a sale and your criteria. Stayblz writes a multi-tab .xlsx: shortlisted hips, session order, sire and dam from the catalog, and a notes column for your bids.</p>
      <p className="sl-demo-badge">Example preview</p>
      <div className="sl-tabs" role="tablist" aria-label="Workbook preview">
        {PREVIEW_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? "is-on" : undefined}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="sl-preview" role="tabpanel">
        <table key={current.id}>
          <thead>
            <tr>{current.heads.map((head) => <th key={head}>{head}</th>)}</tr>
          </thead>
          <tbody>
            {current.rows.map((row, rowIndex) => (
              <tr key={`${current.id}-${rowIndex}`}>
                {row.map((cell, index) => <td key={`${current.id}-${rowIndex}-${index}`}>{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {signedIn ? (
        <button type="button" className="btn btn-primary" onClick={onBuild}>Build Sale-Day Shortlist · $49</button>
      ) : (
        <Link className="btn btn-primary" to="/login" state={{ destination: loginTo }}>Build Sale-Day Shortlist · $49</Link>
      )}
    </section>
  );
}

function ShortlistLaunch({
  sales,
  saleId,
  demo = false,
  hideCta = false,
  starredHipIds = [],
  sexes = [],
  opened = false,
  onOpened,
}: {
  sales: { id: string; name: string }[];
  saleId?: string;
  demo?: boolean;
  hideCta?: boolean;
  starredHipIds?: string[];
  sexes?: string[];
  opened?: boolean;
  onOpened?: (open: boolean) => void;
}) {
  const { user } = useAuth();
  const { active } = useWorkspace();
  const navigate = useNavigate();
  const [books, setBooks] = useState<WorkbookSummary[] | null>(null);
  const [booksError, setBooksError] = useState(false);
  const [booksTry, setBooksTry] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (opened) setOpen(true);
  }, [opened]);
  function closeWizard() {
    setOpen(false);
    onOpened?.(false);
  }
  const [note, setNote] = useState("");
  const here = saleId ? `/auctions/${encodeURIComponent(saleId)}` : "/auctions";
  const choices = sales.filter((sale) => sale.id);
  useEffect(() => {
    if (!user) {
      setBooks([]);
      setBooksError(false);
      return;
    }
    const controller = new AbortController();
    setBooks(null);
    setBooksError(false);
    shortlistApi.list(saleId, active?.id, controller.signal).then((body) => {
      if (!controller.signal.aborted) setBooks(body.workbooks ?? []);
    }).catch((error: unknown) => {
      if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) return;
      if (!controller.signal.aborted) {
        setBooks(null);
        setBooksError(true);
      }
    });
    return () => controller.abort();
  }, [user, saleId, active?.id, booksTry]);
  return (
    <section className="sl-launch" aria-label="Sale-Day Shortlist">
      {!hideCta && (demo ? (
        <ShortlistDemo signedIn={!!user} onBuild={() => setOpen(true)} loginTo={here} />
      ) : user ? (
        <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>Build Sale-Day Shortlist · $49</button>
      ) : (
        <Link className="btn btn-primary" to="/login" state={{ destination: here }}>Build Sale-Day Shortlist · $49</Link>
      ))}
      <div>
        <p className="sl-kicker">My Workbooks</p>
        {booksError && (
          <div className="auc-books-error gx-glass" role="alert">
            <p>Sale workbooks could not be loaded.</p>
            <button type="button" className="btn btn-quiet" onClick={() => setBooksTry((n) => n + 1)}>Retry</button>
          </div>
        )}
        {books && books.length === 0 && !booksError && <p className="auc-empty">No sale workbooks yet.</p>}
        <ul className="sl-books">
          {(books ?? []).map((book) => (
            <li key={book.id}>
              <Link className="sl-book gx-glass" to={`/auctions/workbooks/${encodeURIComponent(book.id)}`}>
                <strong>{book.title}</strong>
                <span>{book.buyerProfileLabel} · {book.kpis.totalPicks} picks · Hammer {dollars(book.kpis.totalHammerSpentCents)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {note && <p role="status">{note}</p>}
      {open && (
        <ShortlistWizard
          sales={choices.length ? choices : saleId ? [{ id: saleId, name: "This sale" }] : []}
          saleId={saleId}
          returnPath={here}
          stableId={active?.id}
          starredHipIds={starredHipIds}
          sexes={sexes}
          onClose={closeWizard}
          onCreated={(id, catalogNote) => {
            setNote(catalogNote);
            navigate(`/auctions/workbooks/${encodeURIComponent(id)}`);
          }}
        />
      )}
    </section>
  );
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
      <ShortlistLaunch demo sales={sales.filter(shownSale).map((sale) => ({ id: sale.id, name: textOf(sale.name) || "Untitled sale" }))} />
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

/** One sale's hips, with a search that is sent to the auction service. */
export function SaleHips() {
  const { saleId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const sex = params.get("sex") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [draft, setDraft] = useState(q);
  const [sale, setSale] = useState<AuctionSale | null>(null);
  const [hips, setHips] = useState<SaleHip[]>([]);
  const [more, setMore] = useState(false);
  const [example, setExample] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [upgrade, setUpgrade] = useState(false);
  const [starred, setStarred] = useState<string[]>([]);

  useEffect(() => setDraft(q), [q]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const next = draft.trim();
      if (next === q) return;
      setParams((current) => {
        const copy = new URLSearchParams(current);
        if (next) copy.set("q", next);
        else copy.delete("q");
        copy.delete("page");
        return copy;
      }, { replace: true });
    }, 300);
    return () => window.clearTimeout(handle);
  }, [draft, q, setParams]);

  useEffect(() => {
    const controller = new AbortController();
    if (page <= 1) setLoading(true);
    setError("");
    runTimed((signal) => Promise.all([auctionApi.sales(signal), auctionApi.sale(saleId, signal), auctionApi.saleHips(saleId, q, page, signal, sex)]), 8_000)
      .then(([sales, single, list]) => {
        if (controller.signal.aborted) return;
        const sample = list.example || sales.example ? exampleSales.find((item) => item.id === saleId) ?? null : null;
        const found = single ?? sales.sales.find((item) => item.id === saleId) ?? sample;
        setSale(found);
        setHips((current) => {
          if (page <= 1) return list.hips;
          const seen = new Set(current.map((hip) => hip.id));
          return [...current, ...list.hips.filter((hip) => !seen.has(hip.id))];
        });
        setMore(list.more);
        setExample(list.example || sales.example);
        setError(found ? "" : list.error);
        setLoading(false);
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Hips could not be loaded.");
        setLoading(false);
      });
    return () => controller.abort();
  }, [saleId, q, sex, page, attempt]);

  function go(nextPage: number) {
    const copy = new URLSearchParams(params);
    if (nextPage > 1) copy.set("page", String(nextPage));
    else copy.delete("page");
    setParams(copy);
  }

  useEffect(() => {
    setHips([]);
  }, [saleId, q, sex]);

  const title = textOf(sale?.name) || "Sale";
  const missing = !loading && !error && !sale && hips.length === 0;

  return (
    <div className="auc-page">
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
      {!missing && (
        <form className="auc-search" role="search" onSubmit={(event) => event.preventDefault()}>
          <label htmlFor="auc-hip-search">Search hips</label>
          <input
            id="auc-hip-search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Hip, sire, dam, or consignor"
            autoComplete="off"
          />
        </form>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}{" "}
          <button type="button" className="btn btn-quiet" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </p>
      )}
      {loading && hips.length === 0 && <p role="status">Loading hips…</p>}
      {!missing && (!loading || hips.length > 0) && (
        <LightCatalog
          saleId={sale?.id || saleId}
          saleName={title}
          hips={hips}
          catalogUrl={sale?.catalog_url}
          listedCount={sale?.hip_count}
          searching={Boolean(q || sex)}
          sex={sex}
          onSex={(next) => {
            setParams((current) => {
              const copy = new URLSearchParams(current);
              if (next) copy.set("sex", next);
              else copy.delete("sex");
              copy.delete("page");
              return copy;
            }, { replace: true });
          }}
          onUpgrade={() => setUpgrade(true)}
          onPicksChange={setStarred}
        />
      )}
      {more && (
        <div className="auc-pager">
          <button type="button" className="btn btn-quiet" disabled={loading} onClick={() => go(page + 1)}>
            {loading ? "Loading…" : "Load more hips"}
          </button>
        </div>
      )}
      {!missing && (
        <ShortlistLaunch
          hideCta
          sales={sale ? [{ id: sale.id, name: textOf(sale.name) || title }] : []}
          saleId={sale?.id || saleId}
          starredHipIds={starred}
          opened={upgrade}
          onOpened={setUpgrade}
        />
      )}
      {sale && <HouseContact sale={sale} />}
    </div>
  );
}
