import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import GlassSelect from "../components/stallions/GlassSelect";
import { useFeatures } from "../features/flags";
import { ApiError, nominationsApi, type NomFilters, type RaceCalendar } from "./api";
import { dayLabel, moneyCents, paymentKindLabel } from "./format";
import StakeWindowToggle from "./StakeWindowToggle";
import { inStakeWindow, latePayBadge, readStakeWindow, type StakeWindow } from "./stakeWindow";
import StakeResults from "./StakeResults";
import { LoadState, NomEmpty, RaceLink } from "./ui";

const EMPTY: NomFilters = { states: [], tracks: [], unmapped: [], unsetBreed: null };

function writeParam(current: URLSearchParams, key: string, value: string) {
  const next = new URLSearchParams(current);
  if (value) next.set(key, value);
  else next.delete(key);
  return next;
}

/** Race search on /nominations. Text, state, and track stay in the URL. */
export default function RaceSearch() {
  const splitOn = useFeatures().stakesUpcomingPast;
  const [params, setParams] = useSearchParams();
  const qParam = params.get("q") ?? "";
  const state = (params.get("state") ?? "").toUpperCase();
  const track = params.get("track") ?? "";
  const windowView: StakeWindow = splitOn ? readStakeWindow(params.get("when")) : "upcoming";
  const [draft, setDraft] = useState(qParam);
  const [filters, setFilters] = useState<NomFilters>(EMPTY);
  const [board, setBoard] = useState<RaceCalendar | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const active = Boolean(qParam.trim() || state || track);

  useEffect(() => {
    setDraft(qParam);
  }, [qParam]);

  useEffect(() => {
    if (draft.trim() === qParam.trim()) return;
    const handle = window.setTimeout(() => {
      setParams((current) => writeParam(current, "q", draft.trim()), { replace: true });
    }, 180);
    return () => window.clearTimeout(handle);
  }, [draft, qParam, setParams]);

  useEffect(() => {
    let live = true;
    nominationsApi
      .filters()
      .then((next) => {
        if (live) setFilters(next);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!active) {
      setBoard(null);
      setError("");
      setLoading(false);
      return;
    }
    let live = true;
    setBoard(null);
    setLoading(true);
    setError("");
    nominationsApi
      .races({ q: qParam.trim() || undefined, state: state || undefined, track: track || undefined, status: splitOn ? "all" : undefined })
      .then((next) => {
        if (!live) return;
        setBoard(next);
        setLoading(false);
      })
      .catch((reason) => {
        if (!live) return;
        setBoard(null);
        setLoading(false);
        setError(reason instanceof ApiError ? reason.message : "The race list couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [active, qParam, state, track, attempt, splitOn]);

  function setFilter(key: "state" | "track", value: string) {
    setParams((current) => writeParam(current, key, value), { replace: true });
  }

  function clear() {
    setDraft("");
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("q");
      next.delete("state");
      next.delete("track");
      return next;
    }, { replace: true });
  }

  const races = (board?.races ?? []).filter((race) => !splitOn || inStakeWindow(race, windowView));
  const total = splitOn ? races.length : (board?.total ?? races.length);
  const chipStates = splitOn
    ? Object.entries(
        (board?.races ?? [])
          .filter((race) => inStakeWindow(race, windowView))
          .reduce<Record<string, number>>((counts, race) => {
            if (race.state) counts[race.state] = (counts[race.state] ?? 0) + 1;
            return counts;
          }, {}),
      ).map(([code, count]) => ({ state: code, name: filters.states.find((item) => item.state === code)?.name || code, count }))
    : filters.states;
  const named = describeFilters(qParam, state, track, filters);
  const trackOptions = [
    { value: "", label: "All tracks" },
    ...filters.tracks.map((item) => ({ value: item.slug || item.id, label: `${item.name} · ${item.count}` })),
  ];
  if (track && !trackOptions.some((option) => option.value === track)) {
    trackOptions.push({ value: track, label: track });
  }

  return (
    <section className="nom-search" aria-labelledby="nom-find-title">
      <h2 id="nom-find-title">Find a race</h2>
      {splitOn ? (
        <StakeWindowToggle
          value={windowView}
          onChange={(next) => setParams((current) => writeParam(current, "when", next === "past" ? "past" : ""), { replace: true })}
        />
      ) : null}
      <form
        className="nom-search-grid"
        onSubmit={(event) => {
          event.preventDefault();
          setParams((current) => writeParam(current, "q", draft.trim()), { replace: true });
        }}
      >
        <label className="nom-field">
          <span>Race, track, or state</span>
          <input
            type="search"
            value={draft}
            maxLength={80}
            enterKeyHint="search"
            autoComplete="off"
            placeholder="Search races"
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
        <GlassSelect label="Track" value={track} onChange={(value) => setFilter("track", value)} options={trackOptions} />
      </form>
      {filters.states.length > 0 && (
        <div className="nom-chips" role="group" aria-label="State">
          <button type="button" className="nom-chip" aria-pressed={state === ""} onClick={() => setFilter("state", "")}>
            All states
          </button>
          {chipStates.map((item) => (
            <button
              key={item.state}
              type="button"
              className="nom-chip"
              aria-pressed={state === item.state}
              onClick={() => setFilter("state", state === item.state ? "" : item.state)}
            >
              {item.name} · {item.count}
            </button>
          ))}
        </div>
      )}
      <LoadState loading={active && loading && !board} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {active && board && !error && total > 0 && (
        <p className="nom-countline" aria-live="polite">
          {loading ? "Searching…" : total === 1 ? "1 race" : `${total} races`}
        </p>
      )}
      {active && board && !loading && total === 0 && !error ? (
        <NomEmpty
          title="No races match this search"
          action={
            <button type="button" className="nom-btn nom-btn-glass" onClick={clear}>
              Clear filters
            </button>
          }
        >
          {`Nothing published matches ${named}. Clear the filters to see every race, or try a different state or track.`}
        </NomEmpty>
      ) : null}
      {active && races.length > 0 && (
        <ol className="nom-list">
          {races.map((race) => {
            const kind = race.nextKind ? paymentKindLabel(race.nextKind) : race.nextLabel;
            return (
              <li key={race.id} className="nom-card gx-glass">
                <p className="nom-horse">
                  <RaceLink id={race.id} name={race.name} />
                </p>
                <p className="nom-meta">{[race.trackName, race.state, race.year ? String(race.year) : ""].filter(Boolean).join(" · ")}</p>
                <p className="nom-meta">{[kind, dayLabel(race.nextDueOn), moneyCents(race.nextAmountCents)].filter(Boolean).join(" · ")}</p>
                {splitOn && latePayBadge(race) ? <p className="nom-late-pay">{latePayBadge(race)}</p> : null}
                {splitOn && windowView === "past" ? <StakeResults result={race.result} /> : null}
                {splitOn && windowView === "past" && race.closedLabel ? <p className="nom-closed">{race.closedLabel}</p> : null}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function describeFilters(q: string, state: string, track: string, filters: NomFilters): string {
  const stateName = filters.states.find((item) => item.state === state)?.name || state;
  const trackName = filters.tracks.find((item) => item.slug === track || item.id === track)?.name || track;
  const parts = [q.trim() ? `“${q.trim()}”` : "", stateName, trackName].filter(Boolean);
  return parts.join(", ") || "these filters";
}
