import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth";
import { useFeatures } from "../../features/flags";
import HorseChooser from "./HorseChooser";
import LoadNotice from "../load/LoadNotice";
import { useTimedLoad } from "../load/useTimedLoad";
import {
  catalogHitLine,
  catalogHitPath,
  choicesFromHits,
  followCatalogSearch,
  loadRecentCatalogs,
  officialLinkLabel,
  THOROUGHBRED_HOUSES,
  QUARTER_HORSE_HOUSES,
  type CatalogConflict,
  type CatalogResolve,
  type CatalogSearchHit,
} from "./saleCatalog";
import "./saleCatalog.css";

/** Member landing for sale catalogs. A bare address is a search, never a dead end. */
export default function CatalogLanding() {
  const { user, loading } = useAuth();
  const flags = useFeatures();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<CatalogSearchHit[] | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [conflict, setConflict] = useState<CatalogConflict | null>(null);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState("");
  const [resolve, setResolve] = useState<CatalogResolve>("");
  const recentLoad = useTimedLoad(
    user ? "catalog-recent" : "",
    (signal) => loadRecentCatalogs(signal),
    [user?.id],
  );
  const recent = recentLoad.data ? recentLoad.data.hits : null;
  const recentHidden = recentLoad.data?.unavailable ?? false;
  const [checking, setChecking] = useState(false);
  const [trouble, setTrouble] = useState(false);
  const [searchError, setSearchError] = useState("");

  async function search(text: string) {
    const name = text.trim();
    if (name.length < 2) return;
    setBusy(true);
    setChecking(true);
    setTrouble(false);
    setHits(null);
    setSuggestions([]);
    setConflict(null);
    setResolve("");
    setSearchError("");
    setSearched(name);
    try {
      await followCatalogSearch({ q: name }, undefined, (found) => {
        const waiting = found.resolveStatus === "pending" || found.resolveStatus === "error";
        setChecking(waiting);
        setTrouble(found.resolveStatus === "error");
        if (!waiting) {
          setHits(found.results);
          setSuggestions(found.suggestions);
          setConflict(found.conflict);
          setResolve(found.resolveStatus);
        }
      });
    } catch (error) {
      setHits([]);
      setChecking(false);
      setSearchError(error instanceof Error ? error.message : "That search could not be finished.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="sc-page sc-built-page">
        <p className="sc-lookup-status" role="status">Loading sale catalogs…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="sc-page sc-built-page">
        <section className="sc-lookup gx-glass">
          <h1>Sale catalogs</h1>
          <p>Sign in to search a horse's catalog page and see pages you've opened.</p>
          <Link className="sc-tap" to="/login" state={{ destination: "/auction/catalog/built" }}>Sign in</Link>
        </section>
      </div>
    );
  }

  return (
    <div className="sc-page sc-built-page sc-home">
      <header className="sc-home-head">
        <h1>Sale catalogs</h1>
        <p>Find a horse's catalog page by name, sire, or dam. You don't need the address.</p>
      </header>
      <form
        className="sc-home-search gx-glass"
        onSubmit={(event) => {
          event.preventDefault();
          void search(q);
        }}
      >
        <label className="sc-find-field">
          <span>Horse, sire, or dam</span>
          <input value={q} autoComplete="off" placeholder="Name, sire, or dam" onChange={(event) => setQ(event.target.value)} />
        </label>
        <button type="submit" className="sc-tap" disabled={busy || q.trim().length < 2}>{busy ? "Searching…" : "Search"}</button>
      </form>
      {searchError && (
        <section className="sc-lookup gx-glass" role="alert">
          <p>{searchError}</p>
          <button type="button" className="sc-tap" onClick={() => void search(searched || q)}>Try again</button>
        </section>
      )}
      {hits && hits.length > 1 && (
        <HorseChooser name={searched} choices={choicesFromHits(hits)} from="/auction/catalog/built" />
      )}
      {hits && hits.length === 1 && (
        <ul className="sc-home-hits">
          {hits.map((hit) => (
            <li key={`${hit.catalogPageId}:${hit.hip}`}>
              <Link className="sc-home-hit gx-glass" to={catalogHitPath(hit, "/auction/catalog/built")} state={hit.built ? { built: hit.built } : undefined}>
                <strong>{hit.displayName}</strong>
                <span>{catalogHitLine(hit)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {conflict && (
        <section className="sc-lookup gx-glass" aria-labelledby="sc-conflict-title">
          <h2 id="sc-conflict-title">This page can't be shown accurately</h2>
          <p>{conflict.name ? `${conflict.name} is listed in catalogs that disagree.` : "Two catalogs disagree on this horse."} The official catalog is the place to read it.</p>
          <div className="sc-official">
            {conflict.sources.map((link) => (
              <a key={link.url} className="sc-tap" href={link.url} target="_blank" rel="noreferrer">{officialLinkLabel(link)}</a>
            ))}
          </div>
        </section>
      )}
      {(checking || trouble) && <p className="sc-lookup-status" role="status">Checking sale catalogs…</p>}
      {trouble && <button type="button" className="sc-tap" onClick={() => void search(searched || q)}>Try again</button>}
      {hits && !hits.length && !busy && !checking && !trouble && !searchError && (
        <section className="sc-lookup gx-glass">
          {!flags.qhCatalogs || resolve === "off" ? (
            <>
              <h2>Quarter Horse catalog pages are not turned on yet</h2>
              <p>Quarter Horse catalog pages are not turned on yet. These open the sale company's site.</p>
              <div className="sc-find-links is-catalogs">
                {QUARTER_HORSE_HOUSES.map((sale) => (
                  <a key={sale.name} className="sc-tap is-quiet" href={sale.href} target="_blank" rel="noreferrer">{sale.name}</a>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2>Nothing matched</h2>
              <p>Check the spelling, or search by the dam. A catalog page may use the sale name instead of the horse's name.</p>
            </>
          )}
          {suggestions.length > 0 && (
            <div className="sc-find-links">
              <p>Try one of these</p>
              {suggestions.slice(0, 5).map((item) => (
                <button key={item} type="button" className="sc-tap is-quiet" onClick={() => { setQ(item); void search(item); }}>{item}</button>
              ))}
            </div>
          )}
          <p>Official catalogs</p>
          <div className="sc-find-links is-catalogs">
            {THOROUGHBRED_HOUSES.map((sale) => (
              <a key={sale.name} className="sc-tap is-quiet" href={sale.href} target="_blank" rel="noreferrer">{sale.name}</a>
            ))}
          </div>
        </section>
      )}
      {!recentHidden && (
        <section className="sc-home-recent" aria-labelledby="sc-recent-title">
          <h2 id="sc-recent-title">Recent catalog pages</h2>
          <LoadNotice loading={recentLoad.loading && recent === null} error={recent === null ? recentLoad.error : ""} hasData={!!recent?.length} loadingText="Loading recent pages…" onRetry={recentLoad.retry} />
          {recentLoad.error && recent && recent.length > 0 && <LoadNotice loading={false} error={recentLoad.error} hasData loadingText="Loading recent pages…" onRetry={recentLoad.retry} />}
          {recent && recent.length === 0 && <p>Pages you open will be listed here.</p>}
          {recent && recent.length > 0 && (
            <ul className="sc-home-hits">
              {recent.map((hit) => (
                <li key={`recent-${hit.catalogPageId}:${hit.hip}`}>
                  <Link className="sc-home-hit gx-glass" to={catalogHitPath(hit, "/auction/catalog/built")}>
                    <strong>{hit.displayName}</strong>
                    <span>{catalogHitLine(hit)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <section className="sc-home-houses" aria-label="Sale companies">
        <h2>Sale companies</h2>
        <p>Thoroughbred</p>
        <div className="sc-find-links is-catalogs">
          {THOROUGHBRED_HOUSES.map((sale) => (
            <a key={sale.name} className="sc-tap is-quiet" href={sale.href} target="_blank" rel="noreferrer">{sale.name}</a>
          ))}
        </div>
        <p>{flags.qhCatalogs ? "Quarter Horse" : "Quarter Horse catalog pages are not turned on yet. These open the sale company's site."}</p>
        <div className="sc-find-links is-catalogs">
          {QUARTER_HORSE_HOUSES.map((sale) => (
            <a key={sale.name} className="sc-tap is-quiet" href={sale.href} target="_blank" rel="noreferrer">{sale.name}</a>
          ))}
        </div>
      </section>
    </div>
  );
}
