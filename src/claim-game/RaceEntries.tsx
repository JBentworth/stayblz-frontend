import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fmtDayOrDate } from "../appTime";
import { StayblzLoading } from "../components/StartupLoader";
import { claimApi, paymentRequired } from "./api";
import { EntriesToolbar, FiltersDrawer } from "./EntryFilters";
import PickCard from "./PickCard";
import { watchFor, type ClaimBoard, type ClaimEntry, type WatchItem } from "./parse";
import {
  DEFAULT_RACE_PAGE_SIZE,
  describeRaceFilters,
  isWholeWindow,
  presentRacePage,
  raceFilterCount,
  racePageCount,
  type RaceKind,
  type RacePageSize,
  type RaceSex,
  type RaceSignal,
  type RaceSort,
} from "./raceEntries";

function datesOn(board: ClaimBoard | null): string[] {
  if (!board) return [];
  const rows = board.orderedEntries.length
    ? board.orderedEntries
    : (board.valueTiers.length ? board.valueTiers : board.tiers).flatMap((tier) => tier.entries);
  return [...new Set(rows.map((entry) => entry.raceDate).filter(Boolean))].sort();
}

function unionNames(current: string[], next: string[]): string[] {
  const seen = new Set(current.map((name) => name.toLowerCase()));
  const merged = current.slice();
  next.forEach((name) => {
    const trimmed = name.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) return;
    seen.add(key);
    merged.push(trimmed);
  });
  merged.sort((left, right) => left.localeCompare(right));
  return merged.join("\0") === current.join("\0") ? current : merged;
}

export default function RaceEntries({
  watch,
  busy,
  onWatch,
  onPayment,
}: {
  watch: WatchItem[] | null;
  busy: string;
  onWatch: (entry: ClaimEntry, on: boolean) => void;
  onPayment: (href: string) => void;
}) {
  const [pageSize, setPageSize] = useState<RacePageSize>(DEFAULT_RACE_PAGE_SIZE);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<RaceSort>("hottest");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [track, setTrack] = useState("");
  const [date, setDate] = useState("");
  const [sire, setSire] = useState("");
  const [race, setRace] = useState<RaceKind>("");
  const [sex, setSex] = useState<RaceSex>("");
  const [signal, setSignal] = useState<RaceSignal>("");
  const [minClaim, setMinClaim] = useState<number | null>(null);
  const [maxClaim, setMaxClaim] = useState<number | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [knownTracks, setKnownTracks] = useState<string[]>([]);
  const [knownSires, setKnownSires] = useState<string[]>([]);
  const [knownDates, setKnownDates] = useState<string[]>([]);
  const [board, setBoard] = useState<ClaimBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const searchReady = useRef(false);
  const localRef = useRef(false);
  const payRef = useRef(onPayment);
  payRef.current = onPayment;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = search.trim();
      setDebounced(next);
      if (searchReady.current) setPage(1);
      searchReady.current = true;
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const query = useMemo(() => ({
    limit: pageSize,
    offset: (page - 1) * pageSize,
    sort,
    sire,
    search: debounced,
    track,
    date,
    race,
    sex,
    signal,
    minClaim,
    maxClaim,
  }), [page, pageSize, sort, sire, debounced, track, date, race, sex, signal, minClaim, maxClaim]);

  useEffect(() => {
    if (localRef.current) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    claimApi
      .raceEntries(query, controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        if (raceFilterCount(query) === 0 && next && isWholeWindow(next, pageSize)) localRef.current = true;
        setBoard(next);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        const href = paymentRequired(reason);
        if (href) {
          payRef.current(href);
          return;
        }
        setBoard(null);
        localRef.current = false;
        setError(reason instanceof Error ? reason.message : "Race entries could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [query, pageSize]);

  const view = board ? presentRacePage(board, query) : null;
  const pageCount = view ? racePageCount(view.total, pageSize) : 1;
  const pages = view && view.hasMore && page >= pageCount ? page + 1 : pageCount;
  const filtered = raceFilterCount(query) > 0;
  const summary = describeRaceFilters(query, (day) => fmtDayOrDate(day) || day);

  useEffect(() => {
    if (!view) return;
    setKnownTracks((current) => unionNames(current, view.tracks));
    setKnownSires((current) => unionNames(current, view.sires));
  }, [view]);

  useEffect(() => {
    const found = datesOn(board);
    if (!found.length) return;
    setKnownDates((current) => {
      const merged = [...new Set([...current, ...found])].sort();
      return merged.join("\0") === current.join("\0") ? current : merged;
    });
  }, [board]);

  const chooseSize = useCallback((size: RacePageSize) => {
    setPageSize(size);
    setPage(1);
  }, []);

  const clearFilters = useCallback(() => {
    setSearch("");
    setDebounced("");
    setTrack("");
    setDate("");
    setSire("");
    setRace("");
    setSex("");
    setSignal("");
    setMinClaim(null);
    setMaxClaim(null);
    setPage(1);
  }, []);

  const closeFilters = useCallback(() => {
    const next = search.trim();
    if (next !== debounced) {
      setDebounced(next);
      setPage(1);
    }
    setFiltersOpen(false);
  }, [search, debounced]);

  const narrow = useCallback((apply: () => void) => {
    apply();
    setPage(1);
  }, []);

  const dateChoices = knownDates.map((day) => ({ value: day, label: fmtDayOrDate(day) || day }));

  return (
    <section className="cg-entries" aria-labelledby="cg-entries-title">
      <header className="cg-entries-head">
        <p className="cg-micro">Next 14 days</p>
        <h3 id="cg-entries-title">Race Entries</h3>
        {!loading && view ? (
          <p className="cg-copy">
            {view.total} horse{view.total === 1 ? "" : "s"}
            {sort === "hottest" ? " · hottest claims first" : sort === "date" ? " · by race date" : " · by claim price"}
          </p>
        ) : null}
      </header>

      <EntriesToolbar
        activeCount={summary.length}
        sort={sort}
        pageSize={pageSize}
        summary={summary}
        filtersOpen={filtersOpen}
        onOpen={() => setFiltersOpen(true)}
        onSort={(next) => {
          setSort(next);
          setPage(1);
        }}
        onPageSize={chooseSize}
        onClear={clearFilters}
      />
      <FiltersDrawer
        open={filtersOpen}
        busy={loading}
        total={view?.total ?? 0}
        search={search}
        track={track}
        date={date}
        race={race}
        minClaim={minClaim}
        maxClaim={maxClaim}
        sire={sire}
        sex={sex}
        signal={signal}
        tracks={knownTracks}
        dates={dateChoices}
        sires={knownSires}
        raceCounts={view?.raceCounts ?? null}
        onSearch={setSearch}
        onTrack={(value) => narrow(() => setTrack(value))}
        onDate={(value) => narrow(() => setDate(value))}
        onRace={(value) => narrow(() => setRace(value))}
        onMinClaim={(value) => narrow(() => setMinClaim(value))}
        onMaxClaim={(value) => narrow(() => setMaxClaim(value))}
        onSire={(value) => narrow(() => setSire(value))}
        onSex={(value) => narrow(() => setSex(value))}
        onSignal={(value) => narrow(() => setSignal(value))}
        onClear={clearFilters}
        onClose={closeFilters}
      />

      {loading ? <StayblzLoading label="Loading race entries…" /> : null}
      {!loading && error ? <p className="cg-copy" role="alert">{error}</p> : null}
      {!loading && !error && view && view.entries.length === 0 ? (
        <section className="cg-empty gx-glass">
          <h3>{filtered ? "No horses match" : "No horses on this board"}</h3>
          <p className="cg-copy">
            {filtered
              ? "Nothing in the next 14 days matches these filters."
              : board?.emptyReason || "Upcoming races will appear here once they are on the board."}
          </p>
        </section>
      ) : null}
      {!loading && !error && view && view.entries.length > 0 ? (
        <ol className="cg-pick-list">
          {view.entries.map((entry, index) => (
            <li key={entry.id}>
              <PickCard
                entry={entry}
                rank={(page - 1) * pageSize + index + 1}
                watch={watchFor(entry, watch ?? [])}
                busy={busy === entry.id}
                showRequirements
                onWatch={(on) => onWatch(entry, on)}
              />
            </li>
          ))}
        </ol>
      ) : null}
      {!loading && !error && view && view.total > 0 ? (
        <nav className="cg-entries-pages" aria-label="Race entry pages">
          <button type="button" className="cg-race-prev" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>
            Prev
          </button>
          <p>Page {Math.min(page, pages)} of {pages}</p>
          <button type="button" className="cg-race-next" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>
            Next
          </button>
        </nav>
      ) : null}
    </section>
  );
}
