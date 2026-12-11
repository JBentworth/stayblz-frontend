import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { stallionsApi } from "./api";
import BreedSwitch from "./BreedSwitch";
import { isKnownBreed, rememberDirectory } from "./breeds";
import { breedLabel } from "./options";
import StallionsNav from "./StallionsNav";
import type { MyStallion, SearchResult } from "./types";

/**
 * Stallions that are not Quarter Horses or Thoroughbreds and not another known breed.
 * The public directory cannot ask for "no breed" (an unknown ?breed= is ignored and would return
 * every stallion), so this page lists the signed-in owner's own, which is the list they can fix.
 * Published stallions with a breed value this site does not know are counted from facets and named
 * by that value, not dropped.
 */
export default function NeedsBreed({ signedIn }: { signedIn: boolean }) {
  const { pathname, search } = useLocation();
  const [mine, setMine] = useState<{ loading: boolean; error: string; list: MyStallion[] }>({ loading: signedIn, error: "", list: [] });
  const [unknown, setUnknown] = useState<{ value: string; count: number }[]>([]);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    rememberDirectory(pathname, search);
  }, [pathname, search]);

  useEffect(() => {
    const c = new AbortController();
    stallionsApi
      .search("", c.signal)
      .then((data: SearchResult) => {
        if (!c.signal.aborted) setUnknown((data.facets?.breeds ?? []).filter((b) => !isKnownBreed(b.value)));
      })
      .catch(() => undefined);
    return () => c.abort();
  }, [version]);

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    setMine((s) => ({ ...s, loading: true, error: "" }));
    stallionsApi
      .mine()
      .then((d) => live && setMine({ loading: false, error: "", list: d.stallions.filter((s) => !isKnownBreed(s.breed)) }))
      .catch((e) => live && setMine((s) => ({ ...s, loading: false, error: e instanceof Error ? e.message : "Your stallions couldn't be loaded." })));
    return () => {
      live = false;
    };
  }, [signedIn, version]);

  const unknownCount = unknown.reduce((sum, b) => sum + b.count, 0);

  return (
    <div className="st-page">
      <StallionsNav
        signedIn={signedIn}
        title="Breed not set"
        lead="These stallions are not listed with Quarter Horses or Thoroughbreds. Set a breed and they move into that list."
      />
      <BreedSwitch current="" search="" />
      {unknownCount > 0 && (
        <p className="st-alert is-warn" role="status">
          {unknownCount === 1 ? "1 published stallion has" : `${unknownCount.toLocaleString("en-US")} published stallions have`} a breed this directory does not list
          {unknown.length ? ` (${unknown.map((b) => (b.value ? breedLabel(b.value) : "no breed")).join(", ")})` : ""}. They stay out of both markets. The owner sets the breed on the stallion's edit page.
        </p>
      )}
      {!signedIn ? (
        <div className="st-empty gx-glass">
          <h2>Log in to fix a stallion you list</h2>
          <p>Quarter Horses and Thoroughbreds are separate lists. A stallion with no breed is not mixed into either one. Sign in and any of yours that need a breed show here.</p>
          <Link to="/login" state={{ destination: "/stallions/needs-breed" }} className="btn btn-primary">
            Log in
          </Link>
        </div>
      ) : mine.loading ? (
        <p className="st-count-line" role="status">
          Loading your stallions…
        </p>
      ) : mine.error ? (
        <div className="st-empty gx-glass" role="alert">
          <h2>Your stallions couldn't be loaded.</h2>
          <p>{mine.error}</p>
          <button type="button" className="btn btn-quiet" onClick={() => setVersion((v) => v + 1)}>
            Try again
          </button>
        </div>
      ) : !mine.list.length ? (
        <div className="st-empty gx-glass">
          <h2>None of your stallions are missing a breed.</h2>
          <p>Each one is already in a breed list. New stallions have to have a breed before they can be published.</p>
          <Link to="/stallions/manage" className="btn btn-quiet">
            My stallions
          </Link>
        </div>
      ) : (
        <ul className="st-mine">
          {mine.list.map((s) => (
            <li key={s.id} className="st-mine-row gx-glass">
              <div className="st-mine-main">
                <div className="st-mine-title">
                  <h2>
                    <Link to={`/stallions/${s.id}`}>{s.name}</Link>
                  </h2>
                  <span className="st-tag is-warn">Breed not set</span>
                </div>
                <p className="st-muted">{s.breed ? `Listed as “${s.breed}”, which is not a breed on this site.` : "No breed has been chosen."} He is not in the Quarter Horse or Thoroughbred list.</p>
              </div>
              <div className="st-mine-actions">
                <Link to={`/stallions/manage/${s.id}`} className="btn btn-primary">
                  Set the breed
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
