import { useEffect, useId, useMemo, useRef, useState } from "react";
import { fmtDayOrDate } from "../appTime";
import { StayblzLoading } from "../components/StartupLoader";
import { claimApi, paymentRequired } from "./api";
import PickCard from "./PickCard";
import { watchFor, type ClaimBoard, type ClaimEntry, type WatchItem } from "./parse";
import {
  DEFAULT_RACE_PAGE_SIZE,
  isWholeWindow,
  presentRacePage,
  racePageCount,
  RACE_PAGE_SIZES,
  type RacePageSize,
  type RaceSort,
} from "./raceEntries";

const SORTS: { id: RaceSort; label: string }[] = [
  { id: "hottest", label: "Hottest" },
  { id: "date", label: "Date" },
  { id: "price", label: "Claim price" },
];

function datesOn(board: ClaimBoard | null): string[] {
  if (!board) return [];
  const rows = board.orderedEntries.length
    ? board.orderedEntries
    : (board.valueTiers.length ? board.valueTiers : board.tiers).flatMap((tier) => tier.entries);
  return [...new Set(rows.map((entry) => entry.raceDate).filter(Boolean))].sort();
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
  const [claimingOnly, setClaimingOnly] = useState(false);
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

  useEffect(() => {
    if (localRef.current) return;
    const controller = new AbortController();
    const query = {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      sort,
      sire,
      search: debounced,
      track,
      date,
      claimingOnly,
    };
    setLoading(true);
    setError("");
    claimApi
      .raceEntries(query, controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        const unfiltered = !query.sire && !query.search && !query.track && !query.date && !query.claimingOnly;
        if (unfiltered && next && isWholeWindow(next, pageSize)) localRef.current = true;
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
  }, [page, pageSize, sort, sire, debounced, track, date, claimingOnly]);

  const query = {
    limit: pageSize,
    offset: (page - 1) * pageSize,
    sort,
    sire,
    search: debounced,
    track,
    date,
    claimingOnly,
  };
  const view = board ? presentRacePage(board, query) : null;
  const dates = useMemo(() => datesOn(board), [board]);
  const pageCount = view ? racePageCount(view.total, pageSize) : 1;
  const pages = view && view.hasMore && page >= pageCount ? page + 1 : pageCount;
  const filtered = Boolean(debounced || track || date || sire || claimingOnly);

  function chooseSize(size: RacePageSize) {
    setPageSize(size);
    setPage(1);
  }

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

      <div className="cg-entries-filters gx-glass">
        <label className="cg-field">
          <span className="cg-micro">Search</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Horse, jockey, trainer, owner"
            aria-label="Search race entries"
            autoComplete="off"
          />
        </label>
        <SireMenu sires={view?.sires ?? []} value={sire} onChange={(next) => { setSire(next); setPage(1); }} />
        <button
          type="button"
          className="cg-switch"
          role="switch"
          aria-checked={claimingOnly}
          onClick={() => {
            setClaimingOnly((on) => !on);
            setPage(1);
          }}
        >
          <span>Claiming races only</span>
          <span className="cg-knob" aria-hidden="true"><i /></span>
        </button>
        <div className="cg-field">
          <span className="cg-micro">Sort</span>
          <div className="cg-seg" role="radiogroup" aria-label="Sort runners">
            {SORTS.map((item) => (
              <button key={item.id} type="button" role="radio" aria-checked={sort === item.id} onClick={() => { setSort(item.id); setPage(1); }}>
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <div className="cg-field">
          <span className="cg-micro">Per page</span>
          <div className="cg-seg" role="radiogroup" aria-label="Horses per page">
            {RACE_PAGE_SIZES.map((size) => (
              <button key={size} type="button" role="radio" aria-checked={pageSize === size} aria-label={`${size} per page`} onClick={() => chooseSize(size)}>
                {size}
              </button>
            ))}
          </div>
        </div>
        {view && view.tracks.length ? (
          <div className="cg-field">
            <span className="cg-micro">Track</span>
            <div className="cg-scroller" role="group" aria-label="Track">
              <button type="button" className="cg-pill-btn" aria-pressed={track === ""} onClick={() => { setTrack(""); setPage(1); }}>
                All tracks
              </button>
              {view.tracks.map((name) => (
                <button key={name} type="button" className="cg-pill-btn" aria-pressed={track === name} onClick={() => { setTrack(name); setPage(1); }}>
                  {name}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {dates.length ? (
          <div className="cg-field">
            <span className="cg-micro">Date</span>
            <div className="cg-scroller" role="group" aria-label="Date">
              <button type="button" className="cg-pill-btn" aria-pressed={date === ""} onClick={() => { setDate(""); setPage(1); }}>
                Any date
              </button>
              {dates.map((day) => (
                <button key={day} type="button" className="cg-pill-btn" aria-pressed={date === day} onClick={() => { setDate(day); setPage(1); }}>
                  {fmtDayOrDate(day)}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {sire ? (
        <ul className="cg-rule-chips" aria-label="Active race filters">
          <li>
            <button type="button" className="cg-rule-chip" aria-label={`Clear sire ${sire}`} onClick={() => { setSire(""); setPage(1); }}>
              <span>Sire · {sire}</span>
              <span aria-hidden="true">×</span>
            </button>
          </li>
        </ul>
      ) : null}

      {loading ? <StayblzLoading label="Loading race entries…" /> : null}
      {!loading && error ? <p className="cg-copy" role="alert">{error}</p> : null}
      {!loading && !error && view && view.entries.length === 0 ? (
        <section className="cg-empty gx-glass">
          <h3>{filtered ? "No horses match" : "No horses on this board"}</h3>
          <p className="cg-copy">
            {filtered
              ? "Nothing in the next 14 days matches this search, track, date, sire, or claiming switch."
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

function SireMenu({ sires, value, onChange }: { sires: string[]; value: string; onChange: (sire: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  useEffect(() => setQuery(value), [value]);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const needle = query.trim().toLowerCase();
  const shown = sires.filter((name) => !needle || name.toLowerCase().includes(needle)).slice(0, 40);
  return (
    <div className={`cg-combo${open ? " is-open" : ""}`} ref={root}>
      <label className="cg-field">
        <span className="cg-micro">Sire</span>
        <input
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label="Sire"
          placeholder="Search sires"
          value={query}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
        />
      </label>
      {open ? (
        <ul id={listId} className="gx-glass" role="listbox" aria-label="Sire">
          {shown.length === 0 ? (
            <li><p className="cg-combo-empty">No sire matches that name yet.</p></li>
          ) : shown.map((name) => (
            <li key={name}>
              <button
                type="button"
                role="option"
                aria-selected={name === value}
                onClick={() => {
                  onChange(name);
                  setQuery(name);
                  setOpen(false);
                }}
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
