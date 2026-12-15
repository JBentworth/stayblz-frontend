import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import GlassSelect from "../components/stallions/GlassSelect";
import { ApiError, nominationsApi, type RaceSummary, type Region, type Track } from "./api";
import { dayLabel, moneyCents } from "./format";
import MonthBoard, { type CalItem } from "./MonthBoard";
import { FilterChips, LoadState, NomEmpty, RaceLink } from "./ui";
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
  const [races, setRaces] = useState<RaceSummary[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [alerts, setAlerts] = useState(false);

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

  const calItems = useMemo(() => {
    const items: CalItem[] = [];
    for (const race of shown) {
      const dates = race.deadlines.length ? race.deadlines : [{ dueOn: race.nextDueOn, label: race.nextLabel }];
      for (const item of dates) {
        if (!item.dueOn) continue;
        items.push({
          key: `${race.id}-${item.dueOn}-${item.label}`,
          dueOn: item.dueOn,
          title: race.name,
          detail: item.label,
          href: `/nominations/races/${race.id}`,
        });
      }
    }
    return items;
  }, [shown]);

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
      {view === "month" && races && shown.length > 0 && <MonthBoard items={calItems} />}
      {alerts && <ReminderSheet onClose={() => setAlerts(false)} />}
    </div>
  );
}
