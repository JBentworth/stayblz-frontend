import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import GlassSelect from "../components/stallions/GlassSelect";
import { useFeatures } from "../features/flags";
import { ApiError, nominationsApi, type CalendarEntry, type RaceCalendar, type RaceSummary, type Region, type Track } from "./api";
import { dayLabel, todayIso } from "./format";
import StakeWindowToggle from "./StakeWindowToggle";
import { inStakeWindow, readStakeWindow, type StakeWindow } from "./stakeWindow";
import MonthBoard, { type CalItem } from "./MonthBoard";
import { FilterChips, LoadState, NomEmpty, RaceLink, TypeFilters } from "./ui";
import { eventGroup, eventLabel, type EventGroup, type EventKind } from "./format";
import NominationsViews from "./NominationsViews";
import ReminderSheet from "./ReminderSheet";
import { dedupeCalendarItems } from "./calendarDedupe";
import "./nominations.css";

type View = "list" | "month";

const RACE_PAGE = 100;

function mergeEntries(current: CalendarEntry[] | null, next: CalendarEntry[] | null): CalendarEntry[] | null {
  if (!next) return current;
  if (!current) return next;
  const seen = new Set(current.map((item) => item.id));
  const extra = next.filter((item) => item.id && !seen.has(item.id));
  return extra.length ? current.concat(extra) : current;
}

export default function CalendarPage() {
  const splitOn = useFeatures().stakesUpcomingPast;
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "month" ? "month" : "list";
  const windowView: StakeWindow = splitOn ? readStakeWindow(params.get("when")) : "upcoming";
  const region = params.get("region") ?? "";
  const track = params.get("track") ?? "";
  const [regions, setRegions] = useState<Region[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [board, setBoard] = useState<RaceCalendar | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [alerts, setAlerts] = useState(false);
  const [types, setTypes] = useState<EventGroup[]>(["deadlines", "trials", "finals", "stakes"]);
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [paging, setPaging] = useState(false);
  const monthQuery = view === "month" ? month : "";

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
    setBoard(null);
    setPaging(true);
    const filter = {
      region: region || undefined,
      track: track || undefined,
      month: monthQuery || undefined,
      status: splitOn ? ("all" as const) : undefined,
    };
    (async () => {
      try {
        let offset = 0;
        const races: RaceSummary[] = [];
        let items: CalendarEntry[] | null = null;
        let total = 0;
        for (let guard = 0; live && guard < 40; guard += 1) {
          const page = await nominationsApi.races({ ...filter, limit: RACE_PAGE, offset });
          if (!live) return;
          const seen = new Set(races.map((race) => race.id).filter(Boolean));
          let added = 0;
          for (const race of page.races) {
            if (race.id && seen.has(race.id)) continue;
            if (race.id) seen.add(race.id);
            races.push(race);
            added += 1;
          }
          items = mergeEntries(items, page.items);
          total = page.total ?? races.length;
          setBoard({ races: races.slice(), items, total });
          if (added === 0 || page.races.length === 0 || (page.total != null && races.length >= page.total)) return;
          offset += page.races.length;
        }
      } catch (reason) {
        if (!live) return;
        setError(reason instanceof ApiError ? reason.message : "The calendar couldn't be loaded.");
      } finally {
        if (live) setPaging(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [region, track, monthQuery, attempt, splitOn]);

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
      if (splitOn && !inStakeWindow(race, windowView)) return false;
      return true;
    });
  }, [races, region, track, splitOn, windowView]);

  const calItems = useMemo(() => {
    const items: CalItem[] = [];
    const covered = new Set<string>();
    if (board?.items) {
      const ids = new Set(shown.map((race) => race.id));
      for (const item of board.items) {
        if (!ids.has(item.raceId) || !types.includes(eventGroup(item.kind))) continue;
        covered.add(item.raceId);
        items.push({
          key: item.id,
          dueOn: item.date,
          title: item.raceName,
          detail: item.label,
          href: `/nominations/races/${item.raceId}`,
          kind: item.kind,
        });
      }
    }
    for (const race of shown) {
      if (covered.has(race.id)) continue;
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
    const deduped = dedupeCalendarItems(items);
    if (!splitOn) return deduped;
    const today = todayIso();
    return deduped.filter((item) => (windowView === "past" ? item.dueOn < today : item.dueOn >= today));
  }, [board, shown, types, splitOn, windowView]);

  return (
    <div className="nom">
      <NominationsViews current="calendar" />
      <header className="nom-head">
        <p className="nom-kicker">Nominations</p>
        <h1>Calendar</h1>
        <p className="nom-lead">Published deadlines only. Each one is a lead checked against the official form.</p>
      </header>
      {splitOn ? (
        <StakeWindowToggle
          value={windowView}
          onChange={(next) => setQuery({ when: next === "past" ? "past" : "" })}
        />
      ) : null}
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
      {paging && races && board && board.total != null && races.length < board.total ? (
        <p className="nom-wait" role="status">
          Loading more races…
        </p>
      ) : null}
      {view === "list" && races && !shown.length && !error ? (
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
      {view === "month" && races && !error ? <MonthBoard items={calItems} month={month} onMonth={setMonth} /> : null}
      {alerts && <ReminderSheet onClose={() => setAlerts(false)} />}
    </div>
  );
}
