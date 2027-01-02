import { useEffect, useRef, useState } from "react";
import { ApiError } from "../../api";
import { useAuth } from "../../auth";
import { catalogScreensOn, useFeatures } from "../../features/flags";
import { community, horseImageUrl, STATUS_LABELS, type SearchResults } from "./api";
import {
  hideRowsCoveredByEntries,
  raceSearchPath,
  searchMyVirtual,
  searchOlderHorses,
  searchPublishedHorses,
  searchRaceHorses,
  searchUpcomingEntriesPage,
  type EntryHit,
  type OlderHit,
  type PublishedHit,
  type RaceHit,
  type VirtualHit,
} from "./quickSearchSources";
import SearchFollowButton from "./SearchFollowButton";
import AddToGroupButton from "../../watch-groups/AddToGroupButton";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";
import StayblzBriefLoader from "../../ai/StayblzBriefLoader";
import {
  catalogDisplayTitle,
  catalogHitLine,
  catalogHitPath,
  catalogReasonLabel,
  confirmedCatalogHits,
  followCatalogSearch,
  type CatalogResolve,
  type CatalogSearchHit,
} from "../auction/saleCatalog";
import SearchMiss from "./SearchMiss";
import { Avatar, Icon } from "./ui";
import {
  canOpenRaceWatch,
  fetchPastRaceSearch,
  finishLabel,
  profileHref,
  raceWatchHref,
  type PastRaceSearchHorse,
  type PastRaceSearchResult,
} from "../../races/raceVideoApi";
import { fmtDay } from "../../appTime";

export type Suggestion =
  | { kind: "person"; id: string; to: string; label: string }
  | { kind: "horse"; id: string; to: string; label: string }
  | { kind: "virtual"; id: string; to: string; label: string }
  | { kind: "race-horse"; id: string; to: string; label: string }
  | { kind: "older-horse"; id: string; to: string; label: string }
  | { kind: "published-horse"; id: string; to: string; label: string }
  | { kind: "entry-horse"; id: string; to: string; label: string }
  | { kind: "all-results"; id: string; to: string; label: string }
  | { kind: "catalog"; id: string; to: string; label: string }
  | { kind: "past-race-horse"; id: string; to: string; label: string }
  | { kind: "past-race"; id: string; to: string; label: string }
  | { kind: "all-members"; id: string; to: string; label: string }
  | { kind: "records"; id: string; to: string; label: string };

/** Opening one of these finds that exact horse or person (the rest are "see all" links). */
export const DIRECT_KINDS: Suggestion["kind"][] = ["person", "horse", "virtual", "race-horse", "older-horse", "published-horse", "entry-horse", "catalog", "past-race-horse", "past-race"];

/**
 * Members and their horses, plus everywhere else a horse is found: your Virtual Stayblz list, US & Canada race data
 * (last 30 days), older US & Canada horses (race history and FormFav profiles) and the earlier published racing records.
 */
export type QuickResults = SearchResults & { virtual: VirtualHit[]; raceHorses: RaceHit[]; older: OlderHit[]; published: PublishedHit[]; catalog: CatalogSearchHit[]; entries: EntryHit[]; pastHorses: PastRaceSearchHorse[]; pastRaces: PastRaceSearchResult[] };

const raceId = (h: RaceHit) => `${h.code}|${h.name}`;

/**
 * Live suggestions for the header search. Waits for a short pause in typing, cancels stale requests, and returns a
 * flat list for keyboard navigation. Race data (last 30 days, then older horses) is asked only from 3 letters and after
 * longer pauses: it shares each person's 60-a-minute race data allowance with the Entries & Results page.
 */
export function useQuickSearch(query: string, enabled: boolean) {
  const { user } = useAuth();
  const featureFlags = useFeatures();
  const catalogOn = catalogScreensOn(featureFlags);
  const entriesOn = featureFlags.searchUpcomingEntries1223;
  const [results, setResults] = useState<QuickResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [entriesPending, setEntriesPending] = useState(false);
  const [entriesFailed, setEntriesFailed] = useState(false);
  const [catalogStatus, setCatalogStatus] = useState<CatalogResolve>("");
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [publishedFailed, setPublishedFailed] = useState(false);
  const text = query.trim();
  const userId = user?.id ?? "";
  useEffect(() => {
    if (!enabled || text.length < 2) {
      setResults(null);
      setLoading(false);
      setEntriesPending(false);
      setEntriesFailed(false);
      setCatalogStatus("");
      setCatalogFailed(false);
      setPublishedFailed(false);
      return;
    }
    const c = new AbortController();
    setLoading(true);
    setFailed(false);
    setEntriesPending(entriesOn);
    setEntriesFailed(false);
    setCatalogFailed(false);
    setPublishedFailed(false);
    setCatalogStatus(catalogOn ? "pending" : "");
    const t = window.setTimeout(() => {
      // Each place shows as soon as it answers; "no results" / "unavailable" only once all have.
      let got: QuickResults = { people: [], horses: [], virtual: [], raceHorses: [], older: [], published: [], catalog: [], entries: [], pastHorses: [], pastRaces: [] };
      const withRaces = text.length >= 3;
      const parts = (withRaces ? 5 : 3) + (catalogOn ? 1 : 0) + (entriesOn ? 1 : 0) + 1;
      let settled = 0;
      let answered = 0;
      const finish = (patch?: Partial<QuickResults>) => {
        if (c.signal.aborted) return;
        settled++;
        if (patch) {
          answered++;
          got = { ...got, ...patch };
          setResults(got);
        }
        if (settled === parts) {
          setLoading(false);
          if (!answered) {
            setResults(null);
            setFailed(true);
          }
        }
      };
      community.search(text, c.signal).then(
        (r) => finish({ people: r.people, horses: r.horses }),
        () => {
          if (c.signal.aborted) return;
          setFailed(true);
          finish();
        },
      );
      if (catalogOn) {
        void (async () => {
          let reported = false;
          try {
            await followCatalogSearch({ q: text }, c.signal, (found) => {
              if (c.signal.aborted) return;
              if (found.resolveStatus === "error") setCatalogFailed(true);
              setCatalogStatus(found.resolveStatus === "pending" ? "pending" : found.resolveStatus === "miss" ? "miss" : found.resolveStatus === "error" ? "" : "ready");
              if (!reported) {
                reported = true;
                finish({ catalog: confirmedCatalogHits(found.results) });
              } else {
                setResults((prev) => (prev ? { ...prev, catalog: confirmedCatalogHits(found.results) } : prev));
              }
            });
          } catch {
            if (!c.signal.aborted) {
              setCatalogFailed(true);
              setCatalogStatus("");
              if (!reported) finish();
            }
          }
        })();
      }
      (userId ? searchMyVirtual(text, userId, c.signal) : Promise.resolve([])).then((v) => finish({ virtual: v }), () => finish());
      fetchPastRaceSearch(text, c.signal, { limit: 6 }).then(
        (page) => finish({ pastHorses: page?.horses ?? [], pastRaces: page?.results ?? [] }),
        () => finish({ pastHorses: [], pastRaces: [] }),
      );
      searchPublishedHorses(text, c.signal).then(
        (r) => finish({ published: r }),
        (error) => {
          if (c.signal.aborted) return;
          // A missing racing-search route counts as no published matches.
          // 503 and other failures say the source is unavailable.
          if (error instanceof ApiError && error.status === 404) {
            finish({ published: [] });
            return;
          }
          setPublishedFailed(true);
          finish();
        },
      );
      if (entriesOn) {
        searchUpcomingEntriesPage(text, c.signal, { limit: 8 }).then(
          (page) => {
            if (c.signal.aborted) return;
            setEntriesPending(false);
            setEntriesFailed(false);
            finish({ entries: page.hits });
          },
          () => {
            if (c.signal.aborted) return;
            setEntriesPending(false);
            setEntriesFailed(true);
            finish({ entries: [] });
          },
        );
      }
      if (withRaces) {
        const race = window.setTimeout(() => searchRaceHorses(text, c.signal).then((r) => finish({ raceHorses: r }), () => finish()), 220);
        // Older horses also ask FormFav's own search: wait a little longer so fast typing doesn't spend the allowance.
        const older = window.setTimeout(() => searchOlderHorses(text, c.signal).then((r) => finish({ older: r }), () => finish()), 420);
        c.signal.addEventListener("abort", () => {
          window.clearTimeout(race);
          window.clearTimeout(older);
        });
      }
    }, 300);
    return () => {
      window.clearTimeout(t);
      c.abort();
    };
  }, [text, enabled, userId, catalogOn, entriesOn, attempt]);

  const items: Suggestion[] = [];
  if (text.length >= 2) {
    for (const p of results?.people ?? []) items.push({ kind: "person", id: p.id, to: `/community/people/${p.id}`, label: p.name });
    for (const h of results?.horses ?? []) items.push({ kind: "horse", id: h.id, to: `/community/horses/${h.id}`, label: h.name });
    for (const h of results?.virtual ?? []) items.push({ kind: "virtual", id: h.id, to: h.to, label: h.name });
    const entries = entriesOn ? (results?.entries ?? []).slice(0, 8) : [];
    const raceHorses = entriesOn ? hideRowsCoveredByEntries(results?.raceHorses ?? [], entries) : (results?.raceHorses ?? []);
    const older = entriesOn ? hideRowsCoveredByEntries(results?.older ?? [], entries) : (results?.older ?? []);
    const published = entriesOn ? hideRowsCoveredByEntries(results?.published ?? [], entries) : (results?.published ?? []);
    for (const h of raceHorses) items.push({ kind: "race-horse", id: raceId(h), to: h.to, label: h.name });
    for (const h of older) items.push({ kind: "older-horse", id: h.key, to: h.to, label: h.name });
    for (const h of published) items.push({ kind: "published-horse", id: h.id, to: h.to, label: h.name });
    for (const h of entries) items.push({ kind: "entry-horse", id: h.id, to: h.to, label: h.name });
    for (const h of results?.pastHorses ?? []) {
      const to = profileHref(h.profilePath, h.name, h.code);
      if (to) items.push({ kind: "past-race-horse", id: h.horseKey || h.name, to, label: h.name });
    }
    for (const row of results?.pastRaces ?? []) {
      if (!canOpenRaceWatch(row)) continue;
      const to = raceWatchHref(row.raceId, row);
      if (to) items.push({ kind: "past-race", id: `${row.raceId}|${row.horseKey}`, to, label: `${row.horseName} · ${row.track}` });
    }
    if (entriesOn && entries.length > 0) {
      items.push({ kind: "all-results", id: "all-results", to: raceSearchPath(text), label: "See all race entries" });
    }
    if (catalogOn) {
      for (const h of (results?.catalog ?? []).slice(0, 3)) items.push({ kind: "catalog", id: `${h.catalogPageId}:${h.matchReason}`, to: catalogHitPath(h, "/"), label: h.displayName });
    }
    items.push({ kind: "all-members", id: "all-members", to: `/community?tab=members&q=${encodeURIComponent(text)}`, label: "See all matching members" });
    // When race-entry matches already offer the Horses list, the second race-horse footer is the same destination.
    if (!(entriesOn && entries.length > 0)) {
      items.push({ kind: "records", id: "records", to: raceSearchPath(text), label: "Search all race horses" });
    }
  }
  return { results, items, loading, failed, catalogStatus, catalogFailed, publishedFailed, entriesPending, entriesFailed, retry: () => setAttempt((n) => n + 1) };
}

/** Wraps the matched part of a name in <mark>. */
function Highlight({ text, query, plain = false }: { text: string; query: string; plain?: boolean }) {
  const i = text.toLowerCase().indexOf(query.toLowerCase());
  if (!query || i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className={plain ? "is-plain" : undefined}>{text.slice(i, i + query.length)}</mark>
      {text.slice(i + query.length)}
    </>
  );
}

export function SearchSuggestions({
  id,
  query,
  results,
  items,
  loading,
  failed,
  onRetry,
  catalogFailed = false,
  publishedFailed = false,
  entriesPending = false,
  entriesFailed = false,
  active,
  onHover,
  onPick,
}: {
  id: string;
  query: string;
  results: QuickResults | null;
  items: Suggestion[];
  loading: boolean;
  failed: boolean;
  onRetry?: () => void;
  catalogStatus?: CatalogResolve;
  catalogFailed?: boolean;
  publishedFailed?: boolean;
  entriesPending?: boolean;
  entriesFailed?: boolean;
  active: number;
  onHover: (index: number) => void;
  onPick: (item: Suggestion) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const featureFlags = useFeatures();
  const catalogOn = catalogScreensOn(featureFlags);
  const entriesOn = featureFlags.searchUpcomingEntries1223;
  const text = query.trim();
  // Keep the highlighted row in view while using the arrow keys.
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);
  if (text.length < 2) return null;

  const people = results?.people ?? [];
  const horses = results?.horses ?? [];
  const virtual = results?.virtual ?? [];
  const entries = entriesOn ? (results?.entries ?? []).slice(0, 8) : [];
  const raceHorses = entriesOn ? hideRowsCoveredByEntries(results?.raceHorses ?? [], entries) : (results?.raceHorses ?? []);
  const older = entriesOn ? hideRowsCoveredByEntries(results?.older ?? [], entries) : (results?.older ?? []);
  const published = entriesOn ? hideRowsCoveredByEntries(results?.published ?? [], entries) : (results?.published ?? []);
  const horseHits = horses.length + virtual.length + raceHorses.length + older.length + published.length + entries.length;
  const catalog = catalogOn ? (results?.catalog ?? []).slice(0, 3) : [];
  const pastHorses = results?.pastHorses ?? [];
  const pastRaces = results?.pastRaces ?? [];
  const total = people.length + horseHits + catalog.length + pastHorses.length + pastRaces.length;
  const indexOf = (kind: Suggestion["kind"], itemId: string) => items.findIndex((i) => i.kind === kind && i.id === itemId);
  const empty = !loading && !failed && !entriesPending && !entriesFailed && !catalogFailed && !publishedFailed && results && !total;
  const row = (index: number) => ({
    id: `${id}-opt-${index}`,
    role: "option" as const,
    "aria-selected": active === index,
    "data-index": index,
    className: `gx-suggest-row${active === index ? " is-active" : ""}`,
    onMouseEnter: () => onHover(index),
    // mousedown keeps focus in the search box until the pick is made
    onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
    onClick: () => onPick(items[index]),
  });

  return (
    <div className="gx-suggest gx-glass" id={id} role="listbox" aria-label="Search suggestions" ref={listRef}>
      {!empty && (
        <div className="gx-suggest-status" aria-live="polite">
          {loading && total === 0 ? (
            entriesOn ? <StayblzBriefLoader compact compactLabel="Searching members, horses and race data…" /> : <><span className="gx-suggest-spinner" aria-hidden="true" /> Searching members, horses and race data…</>
          ) : failed ? (
            <>
              Community search is unavailable right now.{" "}
              {onRetry ? (
                <button type="button" className="gx-suggest-retry" onClick={onRetry}>
                  Retry
                </button>
              ) : (
                "Press Enter to search all race horses."
              )}
            </>
          ) : entriesFailed && total === 0 ? (
            "Race entries could not be loaded. Press Enter to search all race horses."
          ) : (catalogFailed || publishedFailed) && total === 0 ? (
            "Some search sources are unavailable. Press Enter to search all race horses."
          ) : entriesPending && total > 0 ? (
            <>{total} match{total === 1 ? "" : "es"} so far</>
          ) : (
            <>{total} match{total === 1 ? "" : "es"}</>
          )}
        </div>
      )}
      {empty && <SearchMiss query={text} />}

      {people.length > 0 && (
        <div className="gx-suggest-group" role="group" aria-label="Members">
          <div className="gx-suggest-head"><Icon.Users /> Members</div>
          {people.map((p) => {
            const i = indexOf("person", p.id);
            return (
              <div key={p.id} {...row(i)}>
                <Avatar id={p.id} name={p.name} size={34} />
                <span className="gx-suggest-text">
                  <strong><Highlight text={p.name} query={text} />{p.me && <em> · you</em>}</strong>
                  <small>{p.headline || "Stayblz member"}</small>
                </span>
                <span className="gx-suggest-meta">{p.horses} horse{p.horses === 1 ? "" : "s"}</span>
              </div>
            );
          })}
        </div>
      )}

      {horses.length > 0 && (
        <div className="gx-suggest-group" role="group" aria-label="Horses on Stayblz">
          <div className="gx-suggest-head"><Icon.Horse /> Horses on Stayblz</div>
          {horses.map((h) => {
            const i = indexOf("horse", h.id);
            return (
              <div key={h.id} {...row(i)}>
                {h.coverImageId ? (
                  <img className="gx-suggest-thumb" src={horseImageUrl(h.coverImageId)} alt="" loading="lazy" />
                ) : (
                  <span className="gx-suggest-thumb is-empty" aria-hidden="true"><Icon.Horse /></span>
                )}
                <span className="gx-suggest-text">
                  <strong><Highlight text={h.name} query={text} /></strong>
                  <HorsePedigreeLine horse={h} />
                  <small>
                    {[h.breed, h.mine ? "Your horse" : `Owned by ${h.owner.name}`].filter(Boolean).join(" · ")}
                  </small>
                </span>
                <span className={`gx-suggest-status-chip is-${h.status}`}>{STATUS_LABELS[h.status]}</span>
              </div>
            );
          })}
        </div>
      )}

      {virtual.length > 0 && (
        <div className="gx-suggest-group" role="group" aria-label="Your Virtual Stayblz">
          <div className="gx-suggest-head"><Icon.Horse /> Your Virtual Stayblz</div>
          {virtual.map((h) => {
            const i = indexOf("virtual", h.id);
            return (
              <div key={h.id} {...row(i)}>
                <span className="gx-suggest-thumb is-empty" aria-hidden="true"><Icon.Horse /></span>
                <span className="gx-suggest-text">
                  <strong><Highlight text={h.name} query={text} /></strong>
                  <HorsePedigreeLine horse={h} />
                  <small>{[h.breed, "In your Virtual Stayblz list"].filter(Boolean).join(" · ")}</small>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {raceHorses.length > 0 && (
        <div className="gx-suggest-group" role="group" aria-label="Race horses, US and Canada">
          <div className="gx-suggest-head"><Icon.Flag /> Race horses · US &amp; Canada</div>
          {raceHorses.map((h) => {
            const i = indexOf("race-horse", `${h.code}|${h.name}`);
            return (
              <div key={`${h.code}|${h.name}`} {...row(i)}>
                <span className="gx-suggest-thumb is-empty" aria-hidden="true"><Icon.Flag /></span>
                <span className="gx-suggest-text">
                  <strong><Highlight text={h.name} query={text} /></strong>
                  <HorsePedigreeLine horse={h} />
                  <small>
                    {h.code === "harness" ? "Harness" : "Thoroughbred"} · In Entries &amp; Results
                  </small>
                </span>
                <span className="gx-suggest-meta">
                  Last 30 days · {h.starts} start{h.starts === 1 ? "" : "s"} · {h.wins} win{h.wins === 1 ? "" : "s"}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {older.length > 0 && (
        <div className="gx-suggest-group" role="group" aria-label="Older race horses">
          <div className="gx-suggest-head"><Icon.Flag /> Older race horses</div>
          {older.map((h) => {
            const i = indexOf("older-horse", h.key);
            return (
              <div key={h.key} {...row(i)}>
                <span className="gx-suggest-thumb is-empty" aria-hidden="true"><Icon.Flag /></span>
                <span className="gx-suggest-text">
                  <strong><Highlight text={h.name} query={text} /></strong>
                  <HorsePedigreeLine horse={h} />
                  <small>{h.facts}</small>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {catalog.length > 0 && (
        <div className="gx-suggest-group" role="group" aria-label="Sale catalogs">
          <div className="gx-suggest-head"><Icon.Horse /> Sale catalogs</div>
          {catalog.map((hit) => {
            const i = indexOf("catalog", `${hit.catalogPageId}:${hit.matchReason}`);
            return (
              <div key={`${hit.catalogPageId}:${hit.matchReason}`} {...row(i)}>
                <span className="gx-suggest-thumb is-empty" aria-hidden="true"><Icon.Horse /></span>
                <span className="gx-suggest-text gx-catalog-lines">
                  {hit.source === "index" ? (
                    <>
                      <strong><Highlight text={hit.sale || catalogDisplayTitle(hit)} query={text} /></strong>
                      <HorsePedigreeLine horse={hit} />
                      <small>Hip {hit.hip}</small>
                    </>
                  ) : (
                    <>
                      <strong><Highlight text={catalogDisplayTitle(hit)} query={text} /></strong>
                      <HorsePedigreeLine horse={hit} />
                      <small>{catalogHitLine(hit)}</small>
                    </>
                  )}
                </span>
                <span className="gx-catalog-reason">{catalogReasonLabel(hit.matchReason)}</span>
              </div>
            );
          })}
        </div>
      )}

      {pastHorses.length > 0 && (
        <div className="gx-suggest-group" role="group" aria-label="Horses with past races">
          <div className="gx-suggest-head"><Icon.Horse /> Past race horses</div>
          {pastHorses.map((h) => {
            const i = indexOf("past-race-horse", h.horseKey || h.name);
            return (
              <div key={h.horseKey || h.name} {...row(i)}>
                <span className="gx-suggest-thumb is-empty" aria-hidden="true"><Icon.Horse /></span>
                <span className="gx-suggest-text">
                  <strong><Highlight text={h.name} query={text} /></strong>
                  <small>
                    {[h.starts != null ? `${h.starts} ${h.starts === 1 ? "start" : "starts"}` : "", h.lastDate ? `Last raced ${fmtDay(h.lastDate)}` : ""]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {pastRaces.length > 0 && (
        <div className="gx-suggest-group" role="group" aria-label="Past races">
          <div className="gx-suggest-head"><Icon.Flag /> Past races</div>
          {pastRaces.map((race) => {
            const i = indexOf("past-race", `${race.raceId}|${race.horseKey}`);
            return (
              <div key={`${race.raceId}|${race.horseKey}`} {...row(i)}>
                <span className="gx-suggest-thumb is-empty" aria-hidden="true"><Icon.Flag /></span>
                <span className="gx-suggest-text">
                  <strong><Highlight text={race.horseName} query={text} /></strong>
                  <small>
                    {[race.track, race.date ? fmtDay(race.date) : "", race.raceNumber != null ? `Race ${race.raceNumber}` : "", finishLabel(race.finish, race.fieldSize)]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
                {race.video ? <span className="gx-suggest-meta">Video</span> : null}
              </div>
            );
          })}
        </div>
      )}

      {published.length > 0 && (
        <div className="gx-suggest-group" role="group" aria-label="Racing records">
          <div className="gx-suggest-head"><Icon.Trophy /> Racing records</div>
          {published.map((h) => {
            const i = indexOf("published-horse", h.id);
            return (
              <div key={h.id} {...row(i)}>
                <span className="gx-suggest-thumb is-empty" aria-hidden="true"><Icon.Trophy /></span>
                <span className="gx-suggest-text">
                  <strong><Highlight text={h.name} query={text} /></strong>
                  <HorsePedigreeLine horse={h} />
                  <small>{h.facts}</small>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {entriesOn && entriesPending && entries.length === 0 ? (
        <div className="gx-suggest-pending" role="status">
          <StayblzBriefLoader compact compactLabel="Searching race entries…" />
        </div>
      ) : null}

      {entriesOn && entriesFailed && entries.length === 0 ? (
        <p className="gx-suggest-pending" role="status">
          Race entries could not be loaded. Press Enter to search all race horses.
        </p>
      ) : null}

      {catalogFailed ? (
        <p className="gx-suggest-pending" role="status">
          Sale catalog search is unavailable right now. Other matches still show.
        </p>
      ) : null}

      {publishedFailed ? (
        <p className="gx-suggest-pending" role="status">
          Racing records search is unavailable right now. Other matches still show.
        </p>
      ) : null}

      {entries.length > 0 && (
        <div className="gx-suggest-group" role="group" aria-label="Race entries">
          <div className="gx-suggest-head"><Icon.Flag /> Race entries</div>
          {entries.map((h) => {
            const i = indexOf("entry-horse", h.id);
            return (
              <div key={h.id} {...row(i)}>
                <span className="gx-suggest-thumb is-empty is-slate" aria-hidden="true"><Icon.Trophy /></span>
                <span className="gx-suggest-text">
                  <strong>
                    <Highlight text={h.name} query={text} plain />
                    {h.badge ? <span className="gx-suggest-entry-badge">{h.badge}</span> : null}
                  </strong>
                  {h.subtitle ? <small>{h.subtitle}</small> : null}
                  {h.lastLine ? <small>{h.lastLine}</small> : null}
                  {h.pedigree || h.trainer ? <small>{[h.pedigree, h.trainer].filter(Boolean).join(" · ")}</small> : null}
                </span>
                <span className="wg-add">
                  <SearchFollowButton hit={h} />
                  <AddToGroupButton horseName={h.followName || h.name} horseKey={h.code ? `${h.code}|${(h.followName || h.name).toLowerCase()}` : h.id} code={h.code} className="gx-suggest-follow" />
                </span>
              </div>
            );
          })}
          {(() => {
            const i = indexOf("all-results", "all-results");
            if (i < 0) return null;
            return (
              <div {...row(i)}>
                <span className="gx-suggest-icon" aria-hidden="true"><Icon.Search /></span>
                <span className="gx-suggest-text">
                  <strong>{items[i]?.label}</strong>
                  <small>Opens Entries &amp; Results → Horses</small>
                </span>
                <span className="gx-suggest-go" aria-hidden="true"><Icon.Arrow /></span>
              </div>
            );
          })()}
        </div>
      )}

      <div className="gx-suggest-foot" role="group" aria-label="More results">
        {(entries.length > 0 ? (["all-members"] as const) : (["all-members", "records"] as const)).map((kind) => {
          const i = indexOf(kind, kind);
          if (i < 0) return null;
          return (
            <div key={kind} {...row(i)}>
              <span className="gx-suggest-icon" aria-hidden="true">{kind === "records" ? <Icon.Flag /> : <Icon.Search />}</span>
              <span className="gx-suggest-text">
                <strong>{items[i]?.label}</strong>
                <small>
                  {kind === "records"
                    ? entriesOn
                      ? "Opens Entries & Results → Horses"
                      : `for “${text}”`
                    : "Opens the Members directory"}
                </small>
              </span>
              <span className="gx-suggest-go" aria-hidden="true"><Icon.Arrow /></span>
            </div>
          );
        })}
      </div>
      <div className="gx-suggest-keys" aria-hidden="true">
        <span><kbd>↑</kbd><kbd>↓</kbd> to move</span>
        <span><kbd>Enter</kbd> to open</span>
        <span><kbd>Esc</kbd> to close</span>
      </div>
    </div>
  );
}