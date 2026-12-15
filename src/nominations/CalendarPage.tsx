import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import GlassSelect from "../components/stallions/GlassSelect";
import { ApiError, nominationsApi, type RaceCalendar, type Region, type Track } from "./api";
import { dayLabel } from "./format";
import MonthBoard, { type CalItem } from "./MonthBoard";
import { FilterChips, LoadState, NomEmpty, RaceLink, TypeFilters } from "./ui";
import { eventGroup, eventLabel, type EventGroup, type EventKind } from "./format";
import ReminderSheet from "./ReminderSheet";
import "./nominations.css";

type View = "list" | "month";

export default function CalendarPage() {
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "month" ? "month" : "list";
  const region = params.get("region") ?? "";
  const track = params.get("track") ?? "";
  const [regions, setRegions] = useState<Region[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [board, setBoard] = useState<RaceCalendar | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [alerts, setAlerts] = useState(false);
  const [types, setTypes] = useState<EventGroup[]>(["deadlines", "trials", "finals", "stakes"]);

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
      .then((next) => {
        if (live) setBoard(next);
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

  const races = board?.races ?? null;
  const shown = useMemo(() => {
    return (races ?? []).filter((race) => {
      if (region && !race.regionIds.includes(region) && !race.regionSlugs.includes(region)) return false;
      if (track && race.trackId !== track) return false;
      return true;
    });
  }, [races, region, track]);

  const calItems = useMemo(() => {
    const items: CalItem[] = [];
    if (board?.items) {
      const ids = new Set(shown.map((race) => race.id));
      for (const item of board.items) {
        if (!ids.has(item.raceId) || !types.includes(eventGroup(item.kind))) continue;
        items.push({
          key: item.id,
          dueOn: item.date,
          title: item.raceName,
          detail: item.label,
          href: `/nominations/races/${item.raceId}`,
          kind: item.kind,
        });
      }
      return items;
    }
    for (const race of shown) {
      const dated = race.events.length ? [...race.deadlines, ...race.events] : race.deadlines.length ? race.deadlines : [{ dueOn: race.nextDueOn, label: race.nextLabel, kind: "deadline" as EventKind }];
      for (const item of dated) {
        if (!item.dueOn || !types.includes(eventGroup(item.kind))) continue;
        items.push({
          key: `${race.id}-${item.dueOn}-${item.kind}-${item.label}`,
          dueOn: item.dueOn,
          title: race.name,
          detail: item.label,
          href: `/nominations/races/${race.id}`,
          kind: item.kind,
        });
      }
    }
    return items;
  }, [board, shown, types]);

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
      <TypeFilters value={types} onChange={setTypes} />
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
      {view === "list" && calItems.length > 0 && (
        <ol className="nom-list">
          {calItems.map((item) => (
            <li key={item.key} className="nom-card gx-glass">
              <div className="nom-card-main">
                <p className="nom-horse">
                  <span className={`nom-badge is-${eventGroup(item.kind ?? "deadline")}`}>{eventLabel(item.kind ?? "deadline")}</span>
                  {item.href ? <RaceLink id={item.href.split("/").pop() ?? ""} name={item.title} /> : item.title}
                </p>
                <p className="nom-meta">{[item.detail, dayLabel(item.dueOn)].filter(Boolean).join(" · ")}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
      {view === "month" && races && shown.length > 0 && <MonthBoard items={calItems} />}
      {alerts && <ReminderSheet onClose={() => setAlerts(false)} />}
    </div>
  );
}
