import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { fmtDayOrDate } from "../appTime";
import { StayblzLoading } from "../components/StartupLoader";
import { rememberListReturn, useRestoreListScroll } from "../listReturn";
import { claimApi, consentRequired, paymentRequired } from "./api";
import { forgetRaceEntriesBoard, loadRaceEntriesBoard, peekRaceEntriesBoard } from "./raceEntriesPrefetch";
import { isAbortError } from "./cardDisplay";
import { EntriesToolbar, FiltersDrawer, MinScoreSlider, OptionalClaimToggle } from "./EntryFilters";
import PickCard from "./PickCard";
import { watchFor, type ClaimBoard, type ClaimEntry, type WatchItem } from "./parse";
import { readStoredScoutRules } from "./scoutRules";
import {
  DEFAULT_RACE_PAGE_SIZE,
  DEFAULT_RACE_SORT,
  EMPTY_RACE_CHOICE,
  RACE_PAGE_SIZES,
  describeRaceFilters,
  isWholeWindow,
  presentRacePage,
  raceChoiceFromSearch,
  raceEntriesQuery,
  raceFilterCount,
  racePageCount,
  writeRaceChoice,
  type RaceEntryChoice,
  type RaceKindCounts,
  type RacePageSize,
  type RaceSort,
} from "./raceEntryRules";
import {
  raceEntriesSearchForReturn,
  rememberRaceEntriesSearch,
} from "./raceEntrySearch";

type EntryChoice = RaceEntryChoice;
const EMPTY_CHOICE = EMPTY_RACE_CHOICE;

function initialChoiceFrom(viewParams: URLSearchParams): EntryChoice {
  const choice = raceChoiceFromSearch(viewParams);
  if (choice.sexes.length || viewParams.get("sex")) return choice;
  const rules = readStoredScoutRules();
  if (!rules.sexes.length || rules.sexes.includes("gelding")) return choice;
  const sexes: EntryChoice["sexes"] = [];
  if (rules.sexes.includes("mare_filly")) sexes.push("fm");
  if (rules.sexes.includes("horse_colt")) sexes.push("ce");
  return sexes.length ? { ...choice, sexes } : choice;
}

function datesOn(board: ClaimBoard | null): string[] {
  if (!board) return [];
  if (board.dates) return board.dates;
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

function sameChoice(left: EntryChoice, right: EntryChoice): boolean {
  return left.track === right.track
    && left.date === right.date
    && left.sire === right.sire
    && left.race === right.race
    && left.minClaim === right.minClaim
    && left.maxClaim === right.maxClaim
    && left.minScore === right.minScore
    && left.optionalClaim === right.optionalClaim
    && left.sexes.join(",") === right.sexes.join(",")
    && left.signals.join(",") === right.signals.join(",");
}

function readPageSize(raw: string | null): RacePageSize {
  const size = Number(raw);
  return (RACE_PAGE_SIZES as readonly number[]).includes(size) ? (size as RacePageSize) : DEFAULT_RACE_PAGE_SIZE;
}

function readPage(raw: string | null): number {
  const page = Number.parseInt(raw || "1", 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}

function readSort(raw: string | null): RaceSort {
  return raw === "date" || raw === "price" || raw === "hottest" ? raw : DEFAULT_RACE_SORT;
}

export default function RaceEntries({
  watch,
  busy,
  onWatch,
  onPayment,
  onConsentRequired,
}: {
  watch: WatchItem[] | null;
  busy: string;
  onWatch: (entry: ClaimEntry, on: boolean) => void;
  onPayment: (href: string) => void;
  onConsentRequired?: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const viewParams = useMemo(() => raceEntriesSearchForReturn(params), [params]);
  const pageSize = readPageSize(viewParams.get("perPage"));
  const page = readPage(viewParams.get("page"));
  const [sort, setSort] = useState<RaceSort>(() => readSort(viewParams.get("sort")));
  const [attempt, setAttempt] = useState(0);
  const [applied, setApplied] = useState<EntryChoice>(() => initialChoiceFrom(viewParams));
  const [draft, setDraft] = useState<EntryChoice>(() => initialChoiceFrom(viewParams));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [knownTracks, setKnownTracks] = useState<string[]>([]);
  const [knownSires, setKnownSires] = useState<string[]>([]);
  const [knownDates, setKnownDates] = useState<string[]>([]);
  const initialChoice = initialChoiceFrom(viewParams);
  const initialQuery = {
    limit: pageSize,
    offset: (page - 1) * pageSize,
    sort: readSort(viewParams.get("sort")),
    ...initialChoice,
  };
  const cachedBoard = peekRaceEntriesBoard(initialQuery);
  const [board, setBoard] = useState<ClaimBoard | null>(cachedBoard);
  const [boardQuery, setBoardQuery] = useState(() => initialQuery);
  const [loading, setLoading] = useState(!cachedBoard);
  const [error, setError] = useState("");
  const [previewTotal, setPreviewTotal] = useState<number | null>(null);
  const [previewCounts, setPreviewCounts] = useState<RaceKindCounts | null>(null);
  const [counting, setCounting] = useState(false);
  const localRef = useRef(false);
  const boardRef = useRef(board);
  boardRef.current = board;
  const payRef = useRef(onPayment);
  payRef.current = onPayment;

  const query = useMemo(() => ({
    limit: pageSize,
    offset: (page - 1) * pageSize,
    sort,
    ...applied,
  }), [page, pageSize, sort, applied]);

  const writePaging = useCallback((nextPage: number, nextSize: RacePageSize, choice: EntryChoice = applied, nextSort: RaceSort = sort) => {
    setParams((current) => {
      const copy = writeRaceChoice(new URLSearchParams(current), choice);
      if (nextSort === DEFAULT_RACE_SORT) copy.delete("sort");
      else copy.set("sort", nextSort);
      if (nextPage <= 1) copy.delete("page");
      else copy.set("page", String(nextPage));
      if (nextSize === DEFAULT_RACE_PAGE_SIZE) copy.delete("perPage");
      else copy.set("perPage", String(nextSize));
      rememberRaceEntriesSearch(copy);
      return copy;
    }, { replace: true });
  }, [applied, setParams, sort]);

  useEffect(() => {
    rememberRaceEntriesSearch(viewParams);
    if (viewParams.toString() === params.toString()) return;
    setParams(viewParams, { replace: true });
  }, [params, setParams, viewParams]);

  useEffect(() => {
    const next = raceChoiceFromSearch(viewParams);
    setApplied((current) => (sameChoice(current, next) ? current : next));
    setDraft((current) => (sameChoice(current, next) ? current : next));
    setSort(readSort(viewParams.get("sort")));
  }, [viewParams]);

  useEffect(() => {
    if (localRef.current) {
      setBoardQuery(query);
      return;
    }
    let live = true;
    const cached = attempt === 0 ? peekRaceEntriesBoard(query) : null;
    if (cached) {
      if (raceFilterCount(query) === 0 && isWholeWindow(cached, pageSize)) localRef.current = true;
      setBoard(cached);
      setBoardQuery(query);
      setLoading(false);
      setError("");
      loadRaceEntriesBoard(query, undefined, true)
        .then((next) => {
          if (!live || !next) return;
          if (raceFilterCount(query) === 0 && isWholeWindow(next, pageSize)) localRef.current = true;
          setBoard(next);
          setBoardQuery(query);
        })
        .catch(() => undefined);
      return () => {
        live = false;
      };
    }
    if (!boardRef.current) setLoading(true);
    setError("");
    loadRaceEntriesBoard(query, undefined, attempt > 0)
      .then((next) => {
        if (!live) return;
        if (raceFilterCount(query) === 0 && next && isWholeWindow(next, pageSize)) localRef.current = true;
        setBoard(next);
        setBoardQuery(query);
      })
      .catch((reason: unknown) => {
        if (!live || isAbortError(reason)) return;
        if (consentRequired(reason)) {
          onConsentRequired?.();
          return;
        }
        const href = paymentRequired(reason);
        if (href) {
          payRef.current(href);
          return;
        }
        if (boardRef.current) {
          setError("");
          return;
        }
        setBoard(null);
        localRef.current = false;
        setError(reason instanceof Error ? reason.message : "Race entries could not be loaded.");
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [query, pageSize, attempt, onConsentRequired]);

  const pending = loading || raceEntriesQuery(boardQuery) !== raceEntriesQuery(query);
  const view = board ? presentRacePage(board, query) : null;
  const pageCount = view ? racePageCount(view.total, pageSize) : 1;
  const pages = view && view.hasMore && page >= pageCount ? page + 1 : pageCount;
  const filtered = raceFilterCount(query) > 0;
  const summary = describeRaceFilters(query, (day) => fmtDayOrDate(day) || day);
  const listReady = !pending && !error && Boolean(view && view.entries.length > 0);
  useRestoreListScroll(listReady);

  useEffect(() => {
    if (!filtersOpen) return;
    const preview = { limit: pageSize, offset: 0, sort, ...draft };
    const cached = boardRef.current;
    if (localRef.current && cached) {
      const next = presentRacePage(cached, preview);
      setPreviewTotal(next.total);
      setPreviewCounts(next.raceCounts);
      setCounting(false);
      return;
    }
    const controller = new AbortController();
    setCounting(true);
    claimApi
      .raceEntries(preview, controller.signal)
      .then((next) => {
        if (controller.signal.aborted || !next) return;
        const counted = presentRacePage(next, preview);
        setPreviewTotal(counted.total);
        setPreviewCounts(counted.raceCounts);
      })
      .catch((reason: unknown) => {
        if (isAbortError(reason, controller.signal)) return;
        const href = paymentRequired(reason);
        if (href) payRef.current(href);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCounting(false);
      });
    return () => controller.abort();
  }, [filtersOpen, draft, pageSize, sort]);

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
    writePaging(1, size);
  }, [writePaging]);

  const clearFilters = useCallback(() => {
    setApplied(EMPTY_CHOICE);
    setDraft(EMPTY_CHOICE);
    setParams((current) => {
      const copy = writeRaceChoice(new URLSearchParams(current), EMPTY_CHOICE);
      copy.set("sex", "any");
      copy.delete("page");
      rememberRaceEntriesSearch(copy);
      return copy;
    }, { replace: true });
  }, [setParams]);

  const applyDraft = useCallback(() => {
    setApplied((current) => (sameChoice(current, draft) ? current : draft));
    writePaging(1, pageSize, draft);
    setFiltersOpen(false);
  }, [draft, pageSize, writePaging]);

  const applyLiveChoice = useCallback((patch: Partial<EntryChoice>) => {
    const next = { ...applied, ...patch };
    setApplied(next);
    setDraft(next);
    writePaging(1, pageSize, next);
  }, [applied, pageSize, writePaging]);

  const retry = useCallback(() => {
    localRef.current = false;
    forgetRaceEntriesBoard(query);
    setAttempt((current) => current + 1);
  }, [query]);

  const dateChoices = knownDates.map((day) => ({ value: day, label: fmtDayOrDate(day) || day }));
  const shownTotal = filtersOpen ? (previewTotal ?? view?.total ?? 0) : (view?.total ?? 0);

  return (
    <section className={`cg-entries${pending && board ? " is-updating" : ""}`} aria-labelledby="cg-entries-title" aria-busy={pending || undefined}>
      <header className="cg-entries-head">
        <p className="cg-micro">Next 14 days</p>
        <h3 id="cg-entries-title">Race Entries</h3>
        {pending && board ? (
          <p className="cg-copy">Updating race entries…</p>
        ) : board?.stale ? (
          <p className="cg-copy" role="status">Updating…</p>
        ) : !loading && view ? (
          <p className="cg-copy">
            {view.total} horse{view.total === 1 ? "" : "s"}
            {sort === "hottest" ? " · hottest claims first" : sort === "date" ? " · by race date" : " · by claim price"}
          </p>
        ) : null}
      </header>

      <div className="cg-entries-live">
        <MinScoreSlider value={applied.minScore} onChange={(minScore) => applyLiveChoice({ minScore })} />
        <OptionalClaimToggle value={applied.optionalClaim} onChange={(optionalClaim) => applyLiveChoice({ optionalClaim })} />
      </div>

      <EntriesToolbar
        activeCount={summary.length}
        sort={sort}
        pageSize={pageSize}
        summary={summary}
        filtersOpen={filtersOpen}
        onOpen={() => {
          setDraft(applied);
          setPreviewTotal(view?.total ?? null);
          setPreviewCounts(view?.raceCounts ?? null);
          setFiltersOpen(true);
        }}
        onSort={(next) => {
          setSort(next);
          writePaging(1, pageSize, applied, next);
        }}
        onPageSize={chooseSize}
        onClear={clearFilters}
      />
      <FiltersDrawer
        open={filtersOpen}
        counting={counting}
        total={shownTotal}
        track={draft.track}
        date={draft.date}
        race={draft.race}
        minClaim={draft.minClaim}
        maxClaim={draft.maxClaim}
        sire={draft.sire}
        sexes={draft.sexes}
        signals={draft.signals}
        tracks={knownTracks}
        dates={dateChoices}
        sires={knownSires}
        raceCounts={filtersOpen ? previewCounts : (view?.raceCounts ?? null)}
        onTrack={(track) => setDraft((current) => ({ ...current, track }))}
        onDate={(date) => setDraft((current) => ({ ...current, date }))}
        onRace={(race) => setDraft((current) => ({ ...current, race }))}
        onMinClaim={(minClaim) => setDraft((current) => ({ ...current, minClaim }))}
        onMaxClaim={(maxClaim) => setDraft((current) => ({ ...current, maxClaim }))}
        onSire={(sire) => setDraft((current) => ({ ...current, sire }))}
        onSexes={(sexes) => setDraft((current) => ({ ...current, sexes }))}
        onSignals={(signals) => setDraft((current) => ({ ...current, signals }))}
        onClear={clearFilters}
        onApply={applyDraft}
      />

      {loading && !board ? <StayblzLoading label="Loading race entries…" /> : null}
      {!pending && error ? (
        <section className="cg-empty gx-glass cg-error" role="alert">
          <p className="cg-copy">{error}</p>
          <button type="button" className="cg-go" onClick={retry}>Retry</button>
        </section>
      ) : null}
      {!pending && !error && view && view.entries.length === 0 ? (
        <section className="cg-empty gx-glass">
          <h3>{filtered ? "No horses match" : "No horses on this board"}</h3>
          <p className="cg-copy">
            {filtered
              ? "Nothing in the next 14 days matches these filters."
              : board?.emptyReason || "Upcoming races will appear here once they are on the board."}
          </p>
        </section>
      ) : null}
      {!error && view && view.entries.length > 0 ? (
        <ol
          className={`cg-pick-list${pending ? " is-updating" : ""}`}
          onClickCapture={(event) => {
            const link = (event.target as HTMLElement | null)?.closest("a");
            if (!link) return;
            const item = link.closest("li");
            rememberListReturn(item?.id ?? "");
          }}
        >
          {view.entries.map((entry, index) => (
            <li key={entry.id} id={`cg-entry-${entry.id}`}>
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
      {!pending && !error && view && view.total > 0 ? (
        <nav className="cg-entries-pages" aria-label="Race entry pages">
          <button type="button" className="cg-race-prev" disabled={page <= 1} onClick={() => writePaging(Math.max(1, page - 1), pageSize)}>
            Prev
          </button>
          <p>Page {Math.min(page, pages)} of {pages}</p>
          <button type="button" className="cg-race-next" disabled={page >= pages} onClick={() => writePaging(page + 1, pageSize)}>
            Next
          </button>
        </nav>
      ) : null}
    </section>
  );
}
