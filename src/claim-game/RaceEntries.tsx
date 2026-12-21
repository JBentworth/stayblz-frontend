import { useEffect, useMemo, useState } from "react";
import { fmtDayOrDate } from "../appTime";
import { StayblzLoading } from "../components/StartupLoader";
import { claimApi, paymentRequired } from "./api";
import PickCard from "./PickCard";
import {
  DEFAULT_FILTERS,
  entryIsClaiming,
  groupByRace,
  mergeBoards,
  money,
  pooledEntries,
  watchFor,
  type ClaimBoard,
  type ClaimEntry,
  type WatchItem,
} from "./parse";

const PAGE = 500;

function haystack(entry: ClaimEntry): string {
  return [entry.horseName, entry.track, entry.trainer, entry.jockey, entry.owner, entry.sire, entry.dam, entry.raceType, entry.conditions, entry.programNumber]
    .join(" ")
    .toLowerCase();
}

async function loadAllEntries(): Promise<ClaimBoard | null> {
  const filters = { ...DEFAULT_FILTERS, days: 60 };
  let merged: ClaimBoard | null = null;
  let offset = 0;
  for (let page = 0; page < 40; page += 1) {
    const next = await claimApi.board(filters, "", { limit: PAGE, offset });
    if (!next) return merged;
    merged = mergeBoards(merged, next);
    if (!next.hasMore) return merged;
    const count = pooledEntries(next).length;
    if (!count) return merged;
    offset += count;
  }
  return merged;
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
  const [board, setBoard] = useState<ClaimBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [track, setTrack] = useState("");
  const [date, setDate] = useState("");
  const [claimingOnly, setClaimingOnly] = useState(false);

  useEffect(() => {
    let gone = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const next = await loadAllEntries();
        if (gone) return;
        setBoard(next);
      } catch (reason) {
        if (gone) return;
        const href = paymentRequired(reason);
        if (href) {
          onPayment(href);
          return;
        }
        setError(reason instanceof Error ? reason.message : "Race entries could not be loaded.");
      } finally {
        if (!gone) setLoading(false);
      }
    })();
    return () => {
      gone = true;
    };
  }, [onPayment]);

  const all = useMemo(() => (board ? pooledEntries(board) : []), [board]);
  const tracks = useMemo(() => [...new Set(all.map((entry) => entry.track).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [all]);
  const dates = useMemo(() => [...new Set(all.map((entry) => entry.raceDate).filter(Boolean))].sort(), [all]);
  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return all.filter((entry) => {
      if (claimingOnly && !entryIsClaiming(entry)) return false;
      if (track && entry.track.toLowerCase() !== track.toLowerCase()) return false;
      if (date && !entry.raceDate.startsWith(date)) return false;
      if (needle && !haystack(entry).includes(needle)) return false;
      return true;
    });
  }, [all, claimingOnly, track, date, search]);
  const races = useMemo(() => groupByRace(visible), [visible]);

  return (
    <section className="cg-entries" aria-labelledby="cg-entries-title">
      <header className="cg-entries-head">
        <p className="cg-micro">All upcoming</p>
        <h3 id="cg-entries-title">Race Entries</h3>
        {!loading && board ? (
          <p className="cg-copy">
            {visible.length} horse{visible.length === 1 ? "" : "s"} in {races.length} race{races.length === 1 ? "" : "s"}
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
          />
        </label>
        <button type="button" className="cg-switch" role="switch" aria-checked={claimingOnly} onClick={() => setClaimingOnly((on) => !on)}>
          <span>Claiming races only</span>
          <span className="cg-knob" aria-hidden="true">
            <i />
          </span>
        </button>
        {tracks.length ? (
          <div className="cg-field">
            <span className="cg-micro">Track</span>
            <div className="cg-scroller" role="group" aria-label="Track">
              <button type="button" className="cg-pill-btn" aria-pressed={track === ""} onClick={() => setTrack("")}>
                All tracks
              </button>
              {tracks.map((name) => (
                <button key={name} type="button" className="cg-pill-btn" aria-pressed={track === name} onClick={() => setTrack(name)}>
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
              <button type="button" className="cg-pill-btn" aria-pressed={date === ""} onClick={() => setDate("")}>
                Any date
              </button>
              {dates.map((day) => (
                <button key={day} type="button" className="cg-pill-btn" aria-pressed={date === day} onClick={() => setDate(day)}>
                  {fmtDayOrDate(day)}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {loading ? <StayblzLoading label="Loading race entries…" /> : null}
      {!loading && error ? (
        <p className="cg-copy" role="alert">
          {error}
        </p>
      ) : null}
      {!loading && !error && races.length === 0 ? (
        <section className="cg-empty gx-glass">
          <h3>No horses on this board</h3>
          <p className="cg-copy">
            {all.length ? "Nothing matches these filters." : board?.emptyReason || "Upcoming races will appear here once they are on the board."}
          </p>
        </section>
      ) : null}
      {!loading && !error
        ? races.map((race) => {
            const open = race.entries.length > 0 && race.entries.every((entry) => !entryIsClaiming(entry));
            const purse = race.purseLabel || (race.purseUsd != null ? money(race.purseUsd) : "");
            const meta = [race.raceType, [race.distance, race.surface].filter(Boolean).join(" "), race.conditions, purse ? `Purse ${purse}` : "", open ? "Not a claiming race" : ""]
              .filter(Boolean)
              .join(" · ");
            return (
              <section key={race.key} className="cg-race" aria-label={`${race.track || "Track"} race ${race.raceNumber || ""}`.trim()}>
                <header className="cg-race-head">
                  <p className="cg-micro">{race.raceDate ? fmtDayOrDate(race.raceDate) : "Race day"}</p>
                  <h3>
                    {race.track || "Track"}
                    {race.raceNumber ? ` · Race ${race.raceNumber}` : ""}
                  </h3>
                  {meta ? <p className="cg-copy">{meta}</p> : null}
                </header>
                <ol className="cg-pick-list">
                  {race.entries.map((entry, index) => (
                    <li key={entry.id}>
                      <PickCard
                        entry={entry}
                        rank={Number.parseInt(entry.programNumber, 10) || index + 1}
                        watch={watchFor(entry, watch ?? [])}
                        busy={busy === entry.id}
                        onWatch={(on) => onWatch(entry, on)}
                      />
                    </li>
                  ))}
                </ol>
              </section>
            );
          })
        : null}
    </section>
  );
}
