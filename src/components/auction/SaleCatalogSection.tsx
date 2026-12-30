import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../../api";
import { fmtDayOrDate } from "../../appTime";
import { catalogScreensOn, useFeatures } from "../../features/flags";
import { catalogBreed, showDate } from "./format";
import { ExampleNote, ResultBadge } from "./parts";
import { closeCatalogNames } from "./catalogCloseNames";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";
import {
  catalogHitPath,
  catalogHousesForBreed,
  catalogMatchTitle,
  catalogNamesSelf,
  catalogProfileExact,
  catalogSearchBreed,
  confirmCatalogHip,
  dismissCatalogHip,
  dollars,
  followCatalogSearch,
  followCatalogSearchQuietly,
  loadHorseCatalog,
  unlinkCatalogHip,
  type CatalogQuery,
  type CatalogSearchHit,
  type CatalogSuggestion,
  type SaleCatalogPage,
} from "./saleCatalog";
import "./saleCatalog.css";

type CatalogState = { pages: SaleCatalogPage[]; suggested: CatalogSuggestion[]; example: boolean };
type MatchKind = "exact" | "possible" | "linked";

function hipKey(hit: { hipIndexId?: string; catalogPageId?: string; id?: string }): string {
  return hit.hipIndexId || hit.id || hit.catalogPageId || "";
}

/** One card per sale catalog, newest first. Suggested index matches appear when catalog lookup is on. */
export default function SaleCatalogSection({
  horseId,
  horseName = "",
  sire = "",
  dam = "",
  year = "",
  breed = "",
  mine = false,
}: {
  horseId: string;
  horseName?: string;
  sire?: string;
  dam?: string;
  year?: string;
  breed?: string;
  mine?: boolean;
}) {
  const flags = useFeatures();
  const on = catalogScreensOn(flags);
  const [state, setState] = useState<CatalogState | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [showHidden, setShowHidden] = useState(false);

  useEffect(() => {
    if (!on) {
      setState(null);
      return;
    }
    const controller = new AbortController();
    setState(null);
    setShowHidden(false);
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
  const saved = flags.catalogLookup
    ? (Array.isArray(state.suggested) ? state.suggested : []).filter((item) => !catalogNamesSelf(horseName, item.sire, item.dam))
    : [];
  const hidden = saved.filter((item) => item.status === "dismissed");
  const suggested = saved.filter((item) => item.status !== "dismissed" || (mine && showHidden));
  if (!flags.catalogLookup && pages.length === 0 && saved.length === 0) return null;
  const lookupEmpty = flags.catalogLookup && saved.length === 0;

  async function decide(item: CatalogSuggestion, action: "confirm" | "dismiss" | "unlink") {
    if (busy) return;
    setBusy(item.id);
    setNote("");
    try {
      if (action === "confirm") await confirmCatalogHip(horseId, item.id);
      else if (action === "dismiss") await dismissCatalogHip(horseId, item.id);
      else await unlinkCatalogHip(horseId, item.id);
      setState((cur) => {
        if (!cur) return cur;
        const nextStatus = action === "confirm" ? "confirmed" : action === "dismiss" ? "dismissed" : "suggested";
        return {
          ...cur,
          suggested: cur.suggested.map((row) => (row.id === item.id ? { ...row, status: nextStatus, canConfirm: action !== "confirm" } : row)),
        };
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
              horseName={horseName}
              sire={sire}
              dam={dam}
              item={item}
              mine={mine}
              busy={busy === item.id}
              onConfirm={() => void decide(item, "confirm")}
              onDismiss={() => void decide(item, "dismiss")}
              onUnlink={() => void decide(item, "unlink")}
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
      {!lookupEmpty && suggested.length === 0 && pages.length === 0 && (
        <p className="sc-find-empty">No catalog page found yet</p>
      )}
      {lookupEmpty && pages.length === 0 && (
        <CatalogAutoFind
          horseId={horseId}
          name={horseName}
          sire={sire}
          dam={dam}
          year={year}
          breed={breed}
          mine={mine}
          qhCatalogs={flags.qhCatalogs}
          saved={saved}
        />
      )}
      {mine && hidden.length > 0 && lookupEmpty === false && (
        <button type="button" className="sc-quiet-link" onClick={() => setShowHidden((open) => !open)}>
          {showHidden ? "Hide hidden matches" : "Show hidden matches"}
        </button>
      )}
    </section>
  );
}

function CatalogAutoFind({
  horseId,
  name,
  sire,
  dam,
  year,
  breed,
  mine,
  qhCatalogs,
  saved,
}: {
  horseId: string;
  name: string;
  sire: string;
  dam: string;
  year: string;
  breed: string;
  mine: boolean;
  qhCatalogs: boolean;
  saved: CatalogSuggestion[];
}) {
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
  const [statusById, setStatusById] = useState<Record<string, CatalogSuggestion["status"]>>({});
  const [showHidden, setShowHidden] = useState(false);
  const [actionError, setActionError] = useState("");
  const [acting, setActing] = useState("");
  const searchAbort = useRef<AbortController | null>(null);
  const lastQuery = useRef<CatalogQuery>({ name, sire, dam });

  useEffect(() => {
    const next: Record<string, CatalogSuggestion["status"]> = {};
    for (const item of saved) next[item.id] = item.status;
    setStatusById(next);
  }, [saved]);

  function beginSearch(next: CatalogQuery) {
    searchAbort.current?.abort();
    const controller = new AbortController();
    searchAbort.current = controller;
    lastQuery.current = next;
    void search(next, controller.signal);
  }

  async function search(next: CatalogQuery, signal: AbortSignal) {
    const text = [next.name, next.sire, next.dam].map((part) => part?.trim() ?? "").join("");
    if (text.length < 2) {
      setHits([]);
      setSuggestions([]);
      setTrouble(false);
      return;
    }
    setBusy(true);
    setChecking(true);
    setTrouble(false);
    setAlerted("");
    const query = { ...next, year, breed: catalogSearchBreed(breed) };
    const settle = (found: { results: CatalogSearchHit[]; suggestions: string[]; resolveStatus: string }) => {
      if (signal.aborted) return;
      if (found.resolveStatus === "pending") {
        setChecking(true);
        return;
      }
      setChecking(false);
      if (found.resolveStatus === "error") {
        setTrouble(true);
        return;
      }
      setTrouble(false);
      setHits(found.results);
      setSuggestions(found.suggestions);
    };
    try {
      const found = await followCatalogSearch(query, signal, settle);
      if (signal.aborted) return;
      if (found.resolveStatus === "error") {
        setChecking(false);
        setTrouble(true);
        return;
      }
      if (found.results.length === 0 && found.resolveStatus !== "off") {
        void followCatalogSearchQuietly(query, signal, (later) => {
          if (signal.aborted) return;
          if (later.resolveStatus === "pending" || later.resolveStatus === "error") return;
          if (later.results.length === 0) return;
          setTrouble(false);
          setHits(later.results);
          setSuggestions(later.suggestions);
        }).catch(() => undefined);
      }
    } catch {
      if (signal.aborted) return;
      setChecking(false);
      setTrouble(true);
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  useEffect(() => {
    beginSearch({ name, sire, dam });
    return () => searchAbort.current?.abort();
    // Looks up this horse as soon as the profile shows the card.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [horseId, name, sire, dam, year, breed]);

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

  async function decide(hit: CatalogSearchHit, action: "confirm" | "dismiss" | "unlink") {
    const id = hipKey(hit);
    if (acting) return;
    if (!id) {
      if (action === "dismiss") setHits((cur) => (cur ?? []).filter((row) => row !== hit));
      return;
    }
    setActing(id);
    setActionError("");
    try {
      if (action === "confirm") await confirmCatalogHip(horseId, id);
      else if (action === "dismiss") await dismissCatalogHip(horseId, id);
      else await unlinkCatalogHip(horseId, id);
      setStatusById((cur) => ({ ...cur, [id]: action === "confirm" ? "confirmed" : action === "dismiss" ? "dismissed" : "suggested" }));
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "That match could not be saved.");
    } finally {
      setActing("");
    }
  }

  const visibleHits = (hits ?? []).filter((hit) => {
    const status = statusById[hipKey(hit)];
    return status !== "dismissed" || (mine && showHidden);
  });
  const hiddenCount = (hits ?? []).filter((hit) => statusById[hipKey(hit)] === "dismissed").length;
  const best = visibleHits[0];
  const rest = visibleHits.slice(1);
  const exactShown = !!best && (statusById[hipKey(best)] === "confirmed" || catalogProfileExact(best, name, sire, dam));
  const closeNames = manual ? closeCatalogNames(suggestions, [draftName, draftSire, draftDam]) : [];
  return (
    <div className="sc-auto">
      {(checking || (busy && hits === null && !trouble)) && <p role="status">Checking sale catalogs…</p>}
      {trouble && !checking && (
        <>
          <p className="form-error" role="alert">Sale catalogs could not be checked.</p>
          <button type="button" className="sc-tap" onClick={() => beginSearch(lastQuery.current)}>Try again</button>
        </>
      )}
      {actionError ? <p className="form-error" role="alert">{actionError}</p> : null}
      {best && (
        <div className="sc-find-list-wrap">
          <ul className="sc-find-list">
            <li>
              <MatchLink
                hit={best}
                horseName={name}
                sire={sire}
                dam={dam}
                mine={mine}
                status={statusById[hipKey(best)] ?? "suggested"}
                busy={!!hipKey(best) && acting === hipKey(best)}
                onConfirm={() => void decide(best, "confirm")}
                onDismiss={() => void decide(best, "dismiss")}
                onUnlink={() => void decide(best, "unlink")}
              />
            </li>
          </ul>
          {rest.length > 0 && (
            <details className="sc-more-hits">
              <summary>Other possible pages</summary>
              <ul className="sc-find-list">
                {rest.map((hit) => (
                  <li key={hit.catalogPageId || hit.hipIndexId}>
                    <MatchLink
                      hit={hit}
                      horseName={name}
                      sire={sire}
                      dam={dam}
                      mine={mine}
                      status={statusById[hipKey(hit)] ?? "suggested"}
                      busy={!!hipKey(hit) && acting === hipKey(hit)}
                      onConfirm={() => void decide(hit, "confirm")}
                      onDismiss={() => void decide(hit, "dismiss")}
                      onUnlink={() => void decide(hit, "unlink")}
                    />
                  </li>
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
      {hits && !exactShown && (
        <button type="button" className="sc-wrong" onClick={() => setManual((open) => !open)}>
          {manual ? "Hide catalog search" : "Search different catalog details"}
        </button>
      )}
      {mine && hiddenCount > 0 && (
        <button type="button" className="sc-quiet-link" onClick={() => setShowHidden((open) => !open)}>
          {showHidden ? "Hide hidden matches" : "Show hidden matches"}
        </button>
      )}
      {manual && (
        <form
          className="sc-find-form"
          onSubmit={(event) => {
            event.preventDefault();
            beginSearch({ name: draftName, sire: draftSire, dam: draftDam });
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
                <button key={item} type="button" className="sc-tap is-quiet" onClick={() => { setDraftName(item); beginSearch({ name: item }); }}>{item}</button>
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

function matchKind(status: CatalogSuggestion["status"], exact: boolean): MatchKind {
  if (status === "confirmed") return "linked";
  return exact ? "exact" : "possible";
}

function MatchLink({
  hit,
  horseName = "",
  sire = "",
  dam = "",
  mine = false,
  status = "suggested",
  busy = false,
  onConfirm,
  onDismiss,
  onUnlink,
}: {
  hit: CatalogSearchHit;
  horseName?: string;
  sire?: string;
  dam?: string;
  mine?: boolean;
  status?: CatalogSuggestion["status"];
  busy?: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
  onUnlink: () => void;
}) {
  const loc = useLocation();
  const from = loc.pathname + loc.search;
  const year = hit.foalingYear || "";
  const exact = catalogProfileExact(hit, horseName, sire, dam);
  const kind = matchKind(status, exact);
  const price = lineValue(hit, "Price");
  const buyer = lineValue(hit, "Buyer");
  const covering = lineValue(hit, "In foal to");
  const note = hit.note || (kind === "possible" ? lineValue(hit, "Why") : "");
  const fetched = fetchedOn(hit);
  const hip = hit.hip && hit.hip !== "—" ? `Hip ${hit.hip}` : "";
  const foaled = /^\d{4}$/.test(year) ? `Foaled ${year}` : "";
  const stats = [price, buyer, covering ? `In foal to ${covering}` : ""].filter(Boolean).join(" · ");
  const openTo = catalogHitPath(hit, from);
  return (
    <article className="sc-find-card sc-match-card gx-glass" data-match={kind}>
      {kind === "linked" ? <p className="sc-linked-badge">Linked</p> : null}
      {kind === "possible" ? <p className="sc-match-kicker">Possible catalog match</p> : null}
      {kind === "exact" ? <p className="sc-match-kicker">Sale catalog</p> : null}
      <h3>{catalogMatchTitle(hit, horseName)}</h3>
      <HorsePedigreeLine horse={hit} />
      {hit.sale ? <p className="sc-find-sub">{hit.sale}</p> : null}
      {hip ? <p className="sc-find-hip">{hip}</p> : null}
      {foaled ? <p className="sc-find-foaled">{foaled}</p> : null}
      {stats ? <p className="sc-find-stats">{stats}</p> : null}
      {note ? <p className="sc-find-note">{note}</p> : null}
      {mine && kind === "possible" && horseName ? (
        <div className="sc-match-actions">
          <button type="button" className="sc-tap" disabled={busy} onClick={onConfirm}>{busy ? "Saving…" : `Link to ${horseName}`}</button>
          <button type="button" className="sc-quiet-link" disabled={busy} onClick={onDismiss}>Not this horse</button>
        </div>
      ) : null}
      {mine && kind === "exact" ? (
        <button type="button" className="sc-quiet-link" disabled={busy} onClick={onDismiss}>Not this horse</button>
      ) : null}
      {mine && kind === "linked" ? (
        <button type="button" className="sc-quiet-link" disabled={busy} onClick={onUnlink}>Unlink</button>
      ) : null}
      <Link className="sc-tap sc-open" to={openTo} state={hit.built && openTo.startsWith("/auction/catalog/built") ? { built: hit.built } : undefined}>Open catalog page</Link>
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
  horseName,
  sire,
  dam,
  item,
  mine,
  busy,
  onConfirm,
  onDismiss,
  onUnlink,
}: {
  horseId: string;
  horseName: string;
  sire: string;
  dam: string;
  item: CatalogSuggestion;
  mine: boolean;
  busy: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
  onUnlink: () => void;
}) {
  const price = dollars(item.priceCents, item.currency);
  const hipId = /^https?:\/\//i.test(item.id) ? "" : item.id;
  const open = hipId ? `/auction/catalog/hip/${encodeURIComponent(hipId)}?horse=${encodeURIComponent(horseId)}` : "";
  const exact = catalogProfileExact({ horseName: item.horseName, sire: item.sire, dam: item.dam }, horseName, sire, dam);
  const kind = matchKind(item.status === "dismissed" ? "suggested" : item.status, exact);
  return (
    <article className="sc-suggest sc-match-card gx-glass" data-match={kind}>
      {kind === "linked" ? <p className="sc-linked-badge">Linked</p> : null}
      {kind === "possible" && item.status !== "dismissed" ? <p className="sc-match-kicker">Possible catalog match</p> : null}
      {kind === "exact" ? <p className="sc-match-kicker">Sale catalog</p> : null}
      {item.status === "dismissed" ? <p className="sc-match-kicker">Hidden match</p> : null}
      {item.purchased ? <p className="sc-match-kicker">Yours to keep</p> : null}
      <p className="sc-suggest-sale">{item.saleName}</p>
      <p className="sc-hip-badge">Hip {item.hip}</p>
      <HorsePedigreeLine horse={item} />
      {item.year ? <p className="sc-suggest-year">Foaled {item.year}</p> : null}
      {mine && item.status === "suggested" && kind === "possible" && horseName ? (
        <div className="sc-match-actions">
          <button type="button" className="sc-tap" disabled={busy} onClick={onConfirm}>{busy ? "Saving…" : `Link to ${horseName}`}</button>
          <button type="button" className="sc-quiet-link" disabled={busy} onClick={onDismiss}>Not this horse</button>
        </div>
      ) : null}
      {mine && item.status === "suggested" && kind === "exact" ? (
        <button type="button" className="sc-quiet-link" disabled={busy} onClick={onDismiss}>Not this horse</button>
      ) : null}
      {mine && item.status === "confirmed" ? (
        <button type="button" className="sc-quiet-link" disabled={busy} onClick={onUnlink}>Unlink</button>
      ) : null}
      {mine && item.status === "dismissed" && horseName ? (
        <button type="button" className="sc-tap" disabled={busy} onClick={onConfirm}>{busy ? "Saving…" : `Link to ${horseName}`}</button>
      ) : null}
      {open && price && !item.purchased ? (
        <>
          <Link className="sc-tap" to={open}>Unlock catalog page · {price}</Link>
          <p className="sc-pay-note">You're only charged if the page is found.</p>
        </>
      ) : open ? (
        <Link className="sc-tap sc-open" to={open}>Open catalog page</Link>
      ) : null}
      {item.officialCatalogUrl && (
        <a className="sc-source-link" href={item.officialCatalogUrl} target="_blank" rel="noreferrer">Source</a>
      )}
    </article>
  );
}
