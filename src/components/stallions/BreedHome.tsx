import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import { stallionsApi } from "./api";
import BreedSwitch, { OtherBreedLinks } from "./BreedSwitch";
import { MARKETS, OTHER_BREEDS, isKnownBreed, rememberDirectory, searchWithoutBreed } from "./breeds";
import { breedLabel } from "./options";
import StallionsNav from "./StallionsNav";
import { StallionsUnderWork } from "./UnderWork";
import type { SearchResult } from "./types";

/**
 * /stallions is the choice, not a mixed directory. An old ?breed= link goes to that breed's page
 * and keeps the other filters. Counts come from the directory's page-0 facets; the stallions in
 * that response are not rendered.
 */
export default function BreedHome({ signedIn }: { signedIn: boolean }) {
  const [params] = useSearchParams();
  const breed = params.get("breed") ?? "";
  if (isKnownBreed(breed)) {
    const next = new URLSearchParams(params);
    next.delete("breed");
    const query = next.toString();
    const path = breed === "quarter_horse" ? "/stallions/quarter-horses" : breed === "thoroughbred" ? "/stallions/thoroughbreds" : `/stallions/other/${breed}`;
    return <Navigate to={`${path}${query ? `?${query}` : ""}`} replace />;
  }
  return <BreedChooser signedIn={signedIn} />;
}

function BreedChooser({ signedIn }: { signedIn: boolean }) {
  const { search } = useLocation();
  const kept = searchWithoutBreed(search);
  const [state, setState] = useState<{ loading: boolean; error: string; facets: SearchResult["facets"] }>({ loading: true, error: "", facets: undefined });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const c = new AbortController();
    setState((s) => ({ ...s, loading: true, error: "" }));
    stallionsApi
      .search("", c.signal)
      .then((data) => {
        if (!c.signal.aborted) setState({ loading: false, error: "", facets: data.facets });
      })
      .catch((e) => {
        if (!c.signal.aborted) setState((s) => ({ ...s, loading: false, error: e instanceof Error ? e.message : "Stallions couldn't be loaded." }));
      });
    return () => c.abort();
  }, [version]);

  const counts = new Map((state.facets?.breeds ?? []).map((b) => [b.value, b.count]));
  const unknown = (state.facets?.breeds ?? []).filter((b) => !isKnownBreed(b.value));
  const unknownCount = unknown.reduce((sum, b) => sum + b.count, 0);
  const others = OTHER_BREEDS.filter((b) => (counts.get(b.value) ?? 0) > 0);

  return (
    <div className="st-page">
      <StallionsNav
        signedIn={signedIn}
        title="Stallions"
        lead="Quarter Horse and Thoroughbred buyers are different markets. Pick one and stay in it. Search, fees and region apply only to that breed."
        actions={
          <Link to={signedIn ? "/stallions/manage/new" : "/signup"} className="btn btn-primary">
            List your stallion
          </Link>
        }
      />
      <StallionsUnderWork />
      <nav className="st-breed-gate" aria-label="Choose a breed">
        {MARKETS.map((market) => {
          const count = counts.get(market.value);
          return (
            <Link key={market.value} className="st-breed-card gx-glass" to={{ pathname: market.path, search: kept }}>
              <span className="st-breed-mark">{market.short}</span>
              <strong>{market.title}</strong>
              <span>{market.card}</span>
              <span className="st-muted">
                {state.loading && count === undefined ? "Counting…" : count ? (count === 1 ? "1 stallion listed" : `${count.toLocaleString("en-US")} stallions listed`) : "None listed yet"}
              </span>
            </Link>
          );
        })}
      </nav>
      {state.error && (
        <p className="st-alert is-error" role="alert">
          {state.error}{" "}
          <button type="button" className="st-link" onClick={() => setVersion((v) => v + 1)}>
            Try again
          </button>
        </p>
      )}
      {others.length > 0 && (
        <section className="st-panel gx-glass" aria-label="Other breeds">
          <h2 className="st-panel-title">Other breeds</h2>
          <p className="st-muted">Each of these has its own list too. They are not mixed in with Quarter Horses or Thoroughbreds.</p>
          <OtherBreedLinks current="" search={kept} counts={counts} />
        </section>
      )}
      {unknownCount > 0 && (
        <section className="st-panel gx-glass" aria-label="Breed not set">
          <h2 className="st-panel-title">Breed not set</h2>
          <p className="st-muted">
            {unknownCount === 1 ? "1 published stallion is" : `${unknownCount.toLocaleString("en-US")} published stallions are`} outside Quarter Horses and Thoroughbreds
            {unknown.length ? ` (${unknown.map((b) => breedLabel(b.value) || "no breed").join(", ")})` : ""}. They are not mixed into either list.
          </p>
          <Link to="/stallions/needs-breed" className="btn btn-quiet">
            See how to set the breed
          </Link>
        </section>
      )}
      <p className="st-muted">
        A stallion with no breed is not hidden. Owners set it from <Link to={signedIn ? "/stallions/manage?group=unset" : "/stallions/needs-breed"}>My stallions</Link>.
      </p>
    </div>
  );
}

/** Other breeds, one page each. No combined list. */
export function OtherBreeds({ signedIn }: { signedIn: boolean }) {
  const { pathname, search } = useLocation();
  const [facets, setFacets] = useState<SearchResult["facets"]>();
  useEffect(() => {
    rememberDirectory(pathname, search);
  }, [pathname, search]);
  useEffect(() => {
    const c = new AbortController();
    stallionsApi
      .search("", c.signal)
      .then((data) => {
        if (!c.signal.aborted) setFacets(data.facets);
      })
      .catch(() => undefined);
    return () => c.abort();
  }, []);
  const counts = new Map((facets?.breeds ?? []).map((b) => [b.value, b.count]));
  return (
    <div className="st-page">
      <StallionsNav
        signedIn={signedIn}
        title="Other breeds"
        lead="Quarter Horses and Thoroughbreds have their own lists. Every other breed stays on its own page too."
      />
      <BreedSwitch current="" search={search} counts={counts} hideOther />
      <OtherBreedLinks current="" search={search} counts={counts} />
    </div>
  );
}
