import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../../api";
import { fmtDayOrDate } from "../../appTime";
import { catalogScreensOn, useFeatures } from "../../features/flags";
import { catalogBreed, showDate } from "./format";
import { ExampleNote, ResultBadge } from "./parts";
import { closeCatalogNames } from "./catalogCloseNames";
import {
  catalogHitPath,
  catalogHousesForBreed,
  catalogMatchTitle,
  catalogNamesSelf,
  catalogSearchBreed,
  confirmCatalogHip,
  dollars,
  followCatalogSearch,
  loadHorseCatalog,
  type CatalogQuery,
  type CatalogSearchHit,
  type CatalogSuggestion,
  type SaleCatalogPage,
} from "./saleCatalog";
import "./saleCatalog.css";

type CatalogState = { pages: SaleCatalogPage[]; suggested: CatalogSuggestion[]; example: boolean };

/** One card per sale catalog, newest first. Suggested index matches appear when catalog lookup is on. */
export default function SaleCatalogSection({
  horseId,
  horseName = "",
  sire = "",
  dam = "",
  year = "",
  breed = "",
}: {
  horseId: string;
  horseName?: string;
  sire?: string;
  dam?: string;
  year?: string;
  breed?: string;
}) {
  const flags = useFeatures();
  const on = catalogScreensOn(flags);
  const [state, setState] = useState<CatalogState | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!on) {
      setState(null);
      return;
    }
    const controller = new AbortController();
    setState(null);
    loadHorseCatalog(horseId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setState(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ pages: [], suggested: [], example: false });
      });
    return () => controller.abort();
  }, [horseId, on]);

  if (!on || !state) return null;
  const pages = Array.isArray(state.pages) ? state.pages : [];
  const suggested = flags.catalogLookup
    ? (Array.isArray(state.suggested) ? state.suggested : []).filter((item) => !catalogNamesSelf(horseName, item.sire, item.dam))
    : [];
  if (!flags.catalogLookup && pages.length === 0 && suggested.length === 0) return null;
  const lookupEmpty = flags.catalogLookup && suggested.length === 0;

  async function decide(item: CatalogSuggestion, accept: boolean) {
    if (busy) return;
    setBusy(item.id);
    setNote("");
    try {
      await confirmCatalogHip(item.id, accept);
      setState((cur) => {
        if (!cur) return cur;
        const next = accept
          ? cur.suggested.map((row) => (row.id === item.id ? { ...row, status: "confirmed" as const, canConfirm: false } : row))
          : cur.suggested.filter((row) => row.id !== item.id);
        return { ...cur, suggested: next };
      });
    } catch (error) {
      setNote(error instanceof Error ? error.message : "That match could not be saved.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="sc-catalog-block cm-card gx-glass" aria-labelledby="sc-section-title">
      <div className="sc-section-head">
        <h2 id="sc-section-title" className="rc-section-title">Sale catalog</h2>
        <p>{lookupEmpty && pages.length === 0 ? "From the name, sire, and dam on this profile." : "Newest sale first. Each card opens the catalog page."}</p>
      </div>
      {state.example && (
        <ExampleNote>
          Fixture catalog page. The sale service returned no catalog for this horse, so this sample shows the section. It is not this horse's sale.
        </ExampleNote>
      )}
      {note && <p className="form-error" role="alert">{note}</p>}
      <ul className="sc-cards">
        {suggested.map((item) => (
          <li key={item.id}>
            <SuggestionCard
              horseId={horseId}
              item={item}
              busy={busy === item.id}
              onConfirm={() => void decide(item, true)}
              onReject={() => void decide(item, false)}
            />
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
      {lookupEmpty && pages.length === 0 && <CatalogAutoFind name={horseName} sire={sire} dam={dam} year={year} breed={breed} qhCatalogs={flags.qhCatalogs} />}
    </section>
  );
}

function CatalogAutoFind({ name, sire, dam, year, breed, qhCatalogs }: { name: string; sire: string; dam: string; year: string; breed: string; qhCatalogs: boolean }) {
  const [hits, setHits] = useState<CatalogSearchHit[] | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState(false);
  const [draftName, setDraftName] = useState(name);
  const [draftSire, setDraftSire] = useState(sire);
  const [draftDam, setDraftDam] = useState(dam);
  const [alerted, setAlerted] = useState("");
  const [alertError, setAlertError] = useState("");
  const [checking, setChecking] = useState(false);
  const [trouble, setTrouble] = useState(false);
  const searchAbort = useRef<AbortController | null>(null);

  async function search(next: CatalogQuery, signal?: AbortSignal) {
    const text = [next.name, next.sire, next.dam].map((part) => part?.trim() ?? "").join("");
    if (text.length < 2) {
      setHits([]);
      setSuggestions([]);
      return;
    }
    setBusy(true);
    setChecking(true);
    setTrouble(false);
    setAlerted("");
    try {
      await followCatalogSearch({ ...next, year, breed: catalogSearchBreed(breed) }, signal, (found) => {
        if (signal?.aborted) return;
        const waiting = found.resolveStatus === "pending" || found.resolveStatus === "error";
        setChecking(waiting);
        setTrouble(found.resolveStatus === "error");
        if (waiting) return;
        setHits(found.results);
        setSuggestions(found.suggestions);
      });
    } catch {
      if (signal?.aborted) return;
      setChecking(true);
      setTrouble(true);
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    searchAbort.current = controller;
    void search({ name, sire, dam }, controller.signal);
    return () => controller.abort();
    // Looks up this horse as soon as the profile shows the card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, sire, dam, year, breed]);

  async function watch() {
    const q = (manual ? draftName : name).trim() || [sire, dam].filter(Boolean).join(" x ");
    if (q.length < 2) return;
    setAlertError("");
    try {
      await api.post("/api/search/alerts", { q });
      setAlerted("We'll tell you when a page shows up.");
    } catch {
      setAlertError("That alert could not be saved.");
    }
  }

  const best = hits?.[0];
  const rest = hits?.slice(1) ?? [];
  const closeNames = manual ? closeCatalogNames(suggestions, [draftName, draftSire, draftDam]) : [];
  return (
    <div className="sc-auto">
      {(checking || trouble || (busy && hits === null)) && <p role="status">Checking sale catalogs…</p>}
      {trouble && <button type="button" className="sc-tap" onClick={() => {
        searchAbort.current?.abort();
        const next = new AbortController();
        searchAbort.current = next;
        void search({ name: manual ? draftName : name, sire: manual ? draftSire : sire, dam: manual ? draftDam : dam }, next.signal);
      }}>Try again</button>}
      {best && (
        <div className="sc-find-list-wrap">
          <p className="sc-find-lead">{best.identity === "exact" ? "Found on the sale catalog." : "A match is a suggestion, not a confirmed pedigree."}</p>
          <ul className="sc-find-list">
            <li><MatchLink hit={best} horseName={name} /></li>
          </ul>
          {rest.length > 0 && (
            <details className="sc-more-hits">
              <summary>Other possible pages</summary>
              <ul className="sc-find-list">
                {rest.map((hit) => (
                  <li key={hit.catalogPageId}><MatchLink hit={hit} horseName={name} /></li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      {hits && !best && !busy && !checking && !trouble && (
        <div className="sc-find-empty">
          <p>No catalog page found yet</p>
          <p>Stayblz hasn't matched a sale catalog page for this horse. Open a sale company's catalogs, or ask to be told when a page shows up.</p>
          {!qhCatalogs && catalogBreed(breed) === "quarter_horse" && (
            <p>Quarter Horse catalog pages aren't available. These open the sale company's site.</p>
          )}
          <div className="sc-find-links is-catalogs">
            {catalogHousesForBreed(breed).map((sale) => (
              <a key={sale.name} className="sc-tap is-quiet" href={sale.href} target="_blank" rel="noreferrer" aria-label={`${sale.name} catalogs`}>{sale.name}</a>
            ))}
          </div>
          <button type="button" className="sc-tap" onClick={() => void watch()}>Alert me when found</button>
          {alerted && <p role="status">{alerted}</p>}
          {alertError && <p className="form-error" role="alert">{alertError}</p>}
        </div>
      )}
      {hits && (
        <button type="button" className="sc-wrong" onClick={() => setManual((open) => !open)}>
          {manual ? "Hide correction" : "Wrong horse?"}
        </button>
      )}
      {manual && (
        <form
          className="sc-find-form"
          onSubmit={(event) => {
            event.preventDefault();
            void search({ name: draftName, sire: draftSire, dam: draftDam });
          }}
        >
          <label className="sc-find-field">
            <span>Name</span>
            <input value={draftName} autoComplete="off" onChange={(event) => setDraftName(event.target.value)} />
          </label>
          <label className="sc-find-field">
            <span>Sire</span>
            <input value={draftSire} autoComplete="off" onChange={(event) => setDraftSire(event.target.value)} />
          </label>
          <label className="sc-find-field">
            <span>Dam</span>
            <input value={draftDam} autoComplete="off" onChange={(event) => setDraftDam(event.target.value)} />
          </label>
          <button type="submit" className="sc-tap" disabled={busy}>{busy ? "Searching…" : "Search"}</button>
          {closeNames.length > 0 && (
            <div className="sc-find-links">
              <p>Close names, not confirmed as this horse.</p>
              {closeNames.map((item) => (
                <button key={item} type="button" className="sc-tap is-quiet" onClick={() => { setDraftName(item); void search({ name: item }); }}>{item}</button>
              ))}
            </div>
          )}
        </form>
      )}
    </div>
  );
}

function lineValue(hit: CatalogSearchHit, label: string): string {
  return hit.lines?.find((line) => line.label === label)?.value ?? "";
}

function fetchedOn(hit: CatalogSearchHit): string {
  const iso = hit.lines?.find((line) => line.fetchedAt)?.fetchedAt ?? hit.built?.header.source.fetchedAt ?? "";
  return fmtDayOrDate(iso);
}

function sourceHouse(url: string): string {
  try {
    const host = new URL(url).hostname;
    if (host.includes("digital.fasigtipton")) return "Fasig-Tipton Digital";
    if (host.includes("fasigtipton")) return "Fasig-Tipton";
    if (host.includes("keeneland")) return "Keeneland";
    if (host.includes("obs")) return "OBS";
    if (host.includes("heritageplace")) return "Heritage Place";
    return host.replace(/^www\./, "");
  } catch {
    return "Catalog";
  }
}

function MatchLink({ hit, horseName = "" }: { hit: CatalogSearchHit; horseName?: string }) {
  const [confirmed, setConfirmed] = useState("");
  const [confirmError, setConfirmError] = useState("");
  async function confirm() {
    const id = hit.hipIndexId || (hit.source === "index" ? hit.catalogPageId : "");
    setConfirmError("");
    if (!id) {
      setConfirmed(horseName ? `Yes, this is ${horseName}.` : "Yes.");
      return;
    }
    try {
      await confirmCatalogHip(id, true);
      setConfirmed(horseName ? `Yes, this is ${horseName}.` : "Saved.");
    } catch (error) {
      setConfirmError(error instanceof Error ? error.message : "That match could not be saved.");
    }
  }
  const loc = useLocation();
  const from = loc.pathname + loc.search;
  const year = hit.foalingYear || "";
  const found = hit.identity === "exact";
  const price = lineValue(hit, "Price");
  const buyer = lineValue(hit, "Buyer");
  const covering = lineValue(hit, "In foal to");
  const note = hit.note || (!found ? lineValue(hit, "Why") : "");
  const fetched = fetchedOn(hit);
  const subtitle = [hit.sale, hit.hip && hit.hip !== "—" ? `Hip ${hit.hip}` : ""].filter(Boolean).join(" · ");
  const foaled = /^\d{4}$/.test(year) ? `Foaled ${year}` : "";
  const stats = [price, buyer, covering ? `In foal to ${covering}` : ""].filter(Boolean).join(" · ");
  return (
    <article className="sc-find-card gx-glass">
      <p className="sc-suggest-flag">{found ? "Found" : "Suggested match · Not verified"}</p>
      <h3>{catalogMatchTitle(hit, horseName)}</h3>
      {subtitle ? <p className="sc-find-sub">{subtitle}</p> : null}
      {(hit.sire || hit.dam) ? <p className="sc-find-cross">{[hit.sire, hit.dam].filter(Boolean).join(" × ")}</p> : null}
      {foaled ? <p className="sc-find-foaled">{foaled}</p> : null}
      {stats ? <p className="sc-find-stats">{stats}</p> : null}
      {note ? <p className="sc-find-note">{note}</p> : null}
      {horseName ? (
        <button type="button" className="sc-tap is-quiet" onClick={() => void confirm()}>
          {confirmed || `Is this ${horseName}?`}
        </button>
      ) : null}
      {confirmError ? <p className="form-error" role="alert">{confirmError}</p> : null}
      <Link className="sc-tap sc-open" to={catalogHitPath(hit, from)} state={hit.built && catalogHitPath(hit, from).startsWith("/auction/catalog/built") ? { built: hit.built } : undefined}>Open catalog page</Link>
      {hit.officialCatalogUrl ? (
        <a className="sc-source-link" href={hit.officialCatalogUrl} target="_blank" rel="noreferrer">
          Source: {sourceHouse(hit.officialCatalogUrl)}{fetched ? ` · fetched ${fetched}` : ""}
        </a>
      ) : null}
    </article>
  );
}

function SuggestionCard({
  horseId,
  item,
  busy,
  onConfirm,
  onReject,
}: {
  horseId: string;
  item: CatalogSuggestion;
  busy: boolean;
  onConfirm: () => void;
  onReject: () => void;
}) {
  const price = dollars(item.priceCents, item.currency);
  const hipId = /^https?:\/\//i.test(item.id) ? "" : item.id;
  const open = hipId ? `/auction/catalog/hip/${encodeURIComponent(hipId)}?horse=${encodeURIComponent(horseId)}` : "";
  return (
    <article className="sc-suggest gx-glass">
      {item.status === "suggested" ? (
        <p className="sc-suggest-flag">Suggested match · Not verified</p>
      ) : item.purchased ? (
        <p className="sc-suggest-flag">Yours to keep</p>
      ) : null}
      <p className="sc-suggest-sale">{item.saleName}</p>
      <p className="sc-hip-badge">Hip {item.hip}</p>
      <p className="sc-suggest-cross">{item.sire} × {item.dam}</p>
      {item.year ? <p className="sc-suggest-year">{item.year}</p> : null}
      {item.status === "suggested" && item.canConfirm && (
        <div className="sc-suggest-actions">
          <button type="button" className="sc-tap" disabled={busy} onClick={onConfirm}>{busy ? "Saving…" : "Confirm"}</button>
          <button type="button" className="sc-tap is-quiet" disabled={busy} onClick={onReject}>Not this horse</button>
        </div>
      )}
      {open && price && !item.purchased ? (
        <>
          <Link className="sc-tap" to={open}>Unlock catalog page · {price}</Link>
          <p className="sc-pay-note">You're only charged if the page is found.</p>
        </>
      ) : open ? (
        <Link className="sc-tap" to={open}>Open catalog page</Link>
      ) : null}
      {item.officialCatalogUrl && (
        <a className="sc-source-link" href={item.officialCatalogUrl} target="_blank" rel="noreferrer">Source</a>
      )}
    </article>
  );
}
