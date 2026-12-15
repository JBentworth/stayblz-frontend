import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import GlassSelect from "../components/stallions/GlassSelect";
import { ApiError, nominationsApi, type RaceSummary, type Region, type Track } from "./api";
import { fmtDay } from "../appTime";
import { dayLabel, moneyCents, plusDays, todayIso } from "./format";
import { FilterChips, LoadState, NomEmpty, RaceLink } from "./ui";
import ReminderSheet from "./ReminderSheet";
import "./nominations.css";

type View = "list" | "month";

function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

function shiftMonth(key: string, delta: number): string {
  const [year, month] = key.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1 + delta, 1));
  return next.toISOString().slice(0, 7);
}

function monthGrid(key: string): { iso: string; inMonth: boolean }[] {
  const [year, month] = key.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const start = first.getUTCDay();
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: { iso: string; inMonth: boolean }[] = [];
  for (let i = 0; i < start; i += 1) {
    const iso = plusDays(`${key}-01`, i - start);
    cells.push({ iso, inMonth: false });
  }
  for (let day = 1; day <= days; day += 1) {
    cells.push({ iso: `${key}-${String(day).padStart(2, "0")}`, inMonth: true });
  }
  while (cells.length % 7) {
    const prev = cells[cells.length - 1].iso;
    cells.push({ iso: plusDays(prev, 1), inMonth: false });
  }
  return cells;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function CalendarPage() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "month" ? "month" : "list";
  const region = params.get("region") ?? "";
  const track = params.get("track") ?? "";
  const month = params.get("month") || monthKey(todayIso());
  const [regions, setRegions] = useState<Region[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [races, setRaces] = useState<RaceSummary[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [alerts, setAlerts] = useState(false);
  const [day, setDay] = useState("");

  useEffect(() => {
    let live = true;
    Promise.all([nominationsApi.regions(), nominationsApi.tracks()])
      .then(([regionRows, trackRows]) => {
        if (!live) return;
        setRegions(regionRows);
        setTracks(trackRows);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    setError("");
    nominationsApi
      .races({ region: region || undefined, track: track || undefined })
      .then((rows) => {
        if (live) setRaces(rows);
      })
      .catch((reason) => {
        if (live) setError(reason instanceof ApiError ? reason.message : "The calendar couldn't be loaded.");
      });
    return () => {
      live = false;
    };
  }, [region, track, attempt]);

  function setQuery(next: Record<string, string>) {
    const merged = new URLSearchParams(params);
    for (const [key, value] of Object.entries(next)) {
      if (value) merged.set(key, value);
      else merged.delete(key);
    }
    setParams(merged, { replace: true });
  }

  const shown = useMemo(() => {
    return (races ?? []).filter((race) => {
      if (region && !race.regionIds.includes(region) && !race.regionSlugs.includes(region)) return false;
      if (track && race.trackId !== track) return false;
      return true;
    });
  }, [races, region, track]);

  const byDay = useMemo(() => {
    const map = new Map<string, { race: RaceSummary; label: string }[]>();
    for (const race of shown) {
      const dates = race.deadlines.length ? race.deadlines : [{ dueOn: race.nextDueOn, label: race.nextLabel }];
      for (const item of dates) {
        if (!item.dueOn) continue;
        const list = map.get(item.dueOn) ?? [];
        list.push({ race, label: item.label });
        map.set(item.dueOn, list);
      }
    }
    return map;
  }, [shown]);

  const selected = day || `${month}-01`;
  const dayItems = byDay.get(selected) ?? [];

  return (
    <div className="nom">
      <header className="nom-head">
        <p className="nom-kicker">Nominations</p>
        <h1>Calendar</h1>
        <p className="nom-lead">Published deadlines only. Each one is a lead checked against the official form.</p>
      </header>
      <div className="nom-toolbar">
        <FilterChips
          label="Calendar view"
          value={view}
          options={[
            { value: "list", label: "List" },
            { value: "month", label: "Month" },
          ]}
          onChange={(next) => setQuery({ view: next === "list" ? "" : "month" })}
        />
        <div className="nom-toolbar-links">
          <Link className="nom-btn nom-btn-quiet" to="/nominations">
            My schedule
          </Link>
          <button type="button" className="nom-btn" onClick={() => setAlerts(true)}>
            Alert me
          </button>
        </div>
      </div>
      <div className="nom-filters">
        <GlassSelect
          label="Region"
          value={region}
          onChange={(value) => setQuery({ region: value })}
          options={[{ value: "", label: "All regions" }, ...regions.map((item) => ({ value: item.slug || item.id, label: item.name }))]}
        />
        <GlassSelect
          label="Track"
          value={track}
          onChange={(value) => setQuery({ track: value })}
          options={[{ value: "", label: "All tracks" }, ...tracks.map((item) => ({ value: item.id, label: item.name }))]}
        />
      </div>
      <LoadState loading={races === null && !error} error={error} onRetry={() => setAttempt((n) => n + 1)} />
      {races && !shown.length && !error ? (
        <NomEmpty title="No published deadlines for this filter">
          Try another region or track. Deadlines show here after an admin verifies them against the official form.
        </NomEmpty>
      ) : null}
      {view === "list" && shown.length > 0 && (
        <ol className="nom-list">
          {shown.map((race) => (
            <li key={race.id} className="nom-card gx-glass">
              <div className="nom-card-main">
                <p className="nom-horse">
                  <RaceLink id={race.id} name={race.name} />
                  {race.grade ? <span className="nom-band">{race.grade}</span> : null}
                </p>
                <p className="nom-meta">
                  {[race.trackName, race.year ? String(race.year) : "", race.nextLabel, dayLabel(race.nextDueOn), race.nextAmountCents !== null ? moneyCents(race.nextAmountCents) : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
      {view === "month" && races && shown.length > 0 && (
        <section className="nom-month gx-glass" aria-label="Month">
          <div className="nom-month-bar">
            <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setQuery({ month: shiftMonth(month, -1) })}>
              Previous
            </button>
            <h2>{fmtDay(`${month}-01`, { month: "long", year: "numeric" })}</h2>
            <button type="button" className="nom-btn nom-btn-quiet" onClick={() => setQuery({ month: shiftMonth(month, 1) })}>
              Next
            </button>
          </div>
          <div className="nom-weekdays" aria-hidden="true">
            {WEEKDAYS.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
          <div className="nom-days">
            {monthGrid(month).map((cell) => {
              const count = byDay.get(cell.iso)?.length ?? 0;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  className={`nom-day${cell.inMonth ? "" : " is-out"}${cell.iso === selected ? " is-on" : ""}`}
                  aria-pressed={cell.iso === selected}
                  onClick={() => setDay(cell.iso)}
                >
                  <span>{Number(cell.iso.slice(-2))}</span>
                  {count > 0 ? <small>{count}</small> : <small className="nom-day-gap"> </small>}
                </button>
              );
            })}
          </div>
          <div className="nom-day-list">
            <h3>{dayLabel(selected)}</h3>
            {dayItems.length ? (
              <ul>
                {dayItems.map((item) => (
                  <li key={`${item.race.id}-${item.label}`}>
                    <RaceLink id={item.race.id} name={item.race.name} />
                    <span> · {item.label}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No deadline falls on this day. Pick a day with a count, or switch to the list.</p>
            )}
          </div>
        </section>
      )}
      {alerts && <ReminderSheet onClose={() => setAlerts(false)} />}
    </div>
  );
}
