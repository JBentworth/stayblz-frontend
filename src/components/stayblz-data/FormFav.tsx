import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Empty, Icon, Skeletons } from "../community/ui";
import { dateLabel, isISODate, shiftDate, todayISO } from "../racing/format";
import { errorText } from "./detail";
import LoadNotice from "../load/LoadNotice";
import { MEETINGS_TIMEOUT_MS, useTimedLoad } from "../load/useTimedLoad";
import { formFav, type IndexCode, type Meeting, type MeetingRace, type OverviewResult, type RaceWhere } from "./formfavApi";
import { RaceDialog, StatsDialog } from "./formfavDialogs";
import { HorseDialog, HorsesView, PeopleView } from "./FormFavLists";
import AddToVirtualButton from "../virtual/AddToVirtualButton";
import { RaceMoneyPills } from "./RaceMoneyPills";
import AiLaunch from "../../ai/AiLaunch";
import { usDistance } from "./usDistance";
import LiveTvPill from "../tv/LiveTvPill";
import { useLiveBroadcasts } from "../../tv/useLiveBroadcasts";
import {
  CODES,
  COUNTRIES,
  MAX_DAYS,
  MAX_SPAN,
  MIN_DAYS,
  ZONES,
  Toggles,
  clock,
  listParam,
  listValue,
  regionName,
  savedRacingNote,
  type StatsTarget,
} from "./formfavUi";

/**
 * Stayblz Data (FormFav, US + Canada): Meeting (meetings → race form, predictions, results), Horses (A–Z) and Stats
 * (jockeys / trainers A–Z), all through our server. Each view's filters live in the URL.
 */

export type View = "meetings" | "horses" | "stats";

export default function FormFav({ view }: { view: View }) {
  const [params, setParams] = useSearchParams();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [statusError, setStatusError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [stats, setStats] = useState<StatsTarget | null>(null);

  useEffect(() => {
    let live = true;
    setStatusError("");
    formFav
      .status()
      .then((s) => live && setEnabled(s.enabled))
      .catch((e) => live && setStatusError(errorText(e, "Stayblz Racing Data couldn't be reached.")));
    return () => {
      live = false;
    };
  }, [attempt]);

  const set = (values: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(values)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };

  if (statusError)
    return (
      <div className="cm-error" role="alert">
        {statusError}{" "}
        <button type="button" className="cm-link" onClick={() => setAttempt((a) => a + 1)}>
          Try again
        </button>
      </div>
    );
  if (enabled === null) return <Skeletons kind="card" count={6} />;

  return (
    <div className="sd-ff">
      {!enabled && (
        <p className="cm-error" role="status">
          Live Stayblz Racing Data isn't available. Saved racing data is shown when Stayblz has it.
        </p>
      )}
      {view === "meetings" ? (
        <MeetingsView params={params} set={set} onStats={setStats} />
      ) : view === "horses" ? (
        <HorsesView params={params} set={set} onStats={setStats} />
      ) : (
        <PeopleView params={params} set={set} onStats={setStats} />
      )}
      <p className="sd-ff-credit">
        Stayblz Racing Data
      </p>
      {stats && <StatsDialog target={stats} onClose={() => setStats(null)} />}
    </div>
  );
}

// ── Meetings ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Latest day one search can include from today. The server allows MAX_SPAN days, and nothing past MAX_DAYS. */
function upcomingEnd(day: string) {
  return [shiftDate(day, MAX_DAYS), shiftDate(day, MAX_SPAN - 1)].sort()[0];
}

function groupByDate(meetings: Meeting[]) {
  const map = new Map<string, Meeting[]>();
  for (const meeting of meetings) {
    const rows = map.get(meeting.date);
    if (rows) rows.push(meeting);
    else map.set(meeting.date, [meeting]);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, items]) => ({ date, items }));
}

function meetingWord(count: number) {
  return count === 1 ? "meeting" : "meetings";
}

/** A horse the API placed first. Nothing is filled in when that placing is missing. */
type Winner = { name: string; jockey: string | null };

/** Meetings and the overview both name a country, but not always with the same spelling. */
function countryKey(country: string | null | undefined) {
  const value = (country ?? "").trim().toLowerCase();
  if (value === "us" || value === "usa") return "us";
  if (value === "ca" || value === "can") return "ca";
  return value;
}

function raceKey(date: string, code: string, country: string | null | undefined, slug: string, number: number) {
  return `${date}|${code}|${countryKey(country)}|${slug.trim().toLowerCase()}|${number}`;
}

function winnerFromPlacings(
  placings: { name: string | null; jockey?: string | null; position: number | null; scratched?: boolean }[] | null | undefined,
): Winner | null {
  const win = placings?.find((p) => !p.scratched && p.position === 1 && p.name?.trim());
  if (!win?.name) return null;
  return { name: win.name.trim(), jockey: win.jockey?.trim() || null };
}

function winnersFromOverview(races: OverviewResult[]) {
  const map = new Map<string, Winner>();
  for (const race of races) {
    if (race.raceNumber == null || !race.slug) continue;
    const win = race.placings.find((p) => p.position === 1 && p.name.trim());
    if (!win) continue;
    map.set(raceKey(race.date, race.code, race.country, race.slug, race.raceNumber), {
      name: win.name.trim(),
      jockey: win.jockey,
    });
  }
  return map;
}

/** Results already read for an expanded meeting. Null means the race was checked and has no winner. */
const fetchedWinners = new Map<string, Winner | null>();

/** A race whose post time has passed, or any race on a day before today. */
function raceHasStarted(meeting: Meeting, race: MeetingRace, now = Date.now()) {
  if (race.abandoned || meeting.abandoned) return false;
  const today = todayISO();
  if (meeting.date < today) return true;
  if (meeting.date > today || !race.startTime) return false;
  const at = Date.parse(race.startTime);
  return !Number.isNaN(at) && at <= now - 15 * 60 * 1000;
}

/** A known winner, or a past race opened from Results, starts on the result. */
function openOnResult(resultsMode: boolean, meeting: Meeting, race: MeetingRace, winner: Winner | null) {
  if (race.abandoned || meeting.abandoned) return false;
  if (winner) return true;
  return resultsMode && (meeting.date < todayISO() || raceHasStarted(meeting, race));
}

function chipLabel(iso: string) {
  return new Date(iso + "T12:00:00Z").toLocaleDateString(undefined, {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function WinnerMark({ name, count }: { name?: string | null; count: number }) {
  if (count > 1) {
    return (
      <span className="sd-winner">
        <Icon.Trophy />
        <span className="sd-winner-text">{count} winners</span>
      </span>
    );
  }
  if (!name) return null;
  return (
    <span className="sd-winner">
      <Icon.Trophy />
      <span className="sd-winner-text">Won by {name}</span>
    </span>
  );
}

function MeetingsView({
  params,
  set,
  onStats,
}: {
  params: URLSearchParams;
  set: (values: Record<string, string>) => void;
  onStats: (t: StatsTarget) => void;
}) {
  const today = todayISO();
  const min = shiftDate(today, MIN_DAYS);
  const max = shiftDate(today, MAX_DAYS);
  const horizon = upcomingEnd(today);
  const inWindow = (v: string | null): v is string => isISODate(v) && v >= min && v <= max;
  const rawFrom = params.get("from");
  const rawTo = params.get("to");
  // Entries (the default) is every upcoming day. Results is the latest week the search can cover, newest day first.
  const resultsMode = params.get("mode") === "results";
  const recentFrom = shiftDate(today, 1 - MAX_SPAN);
  const custom = inWindow(rawFrom) || inWindow(rawTo);
  const queryFrom = !custom ? (resultsMode ? recentFrom : today) : inWindow(rawFrom) ? rawFrom : today;
  const queryCap = [max, shiftDate(queryFrom, MAX_SPAN - 1)].sort()[0];
  const queryTo = !custom ? (resultsMode ? today : horizon) : inWindow(rawTo) && rawTo >= queryFrom && rawTo <= queryCap ? rawTo : queryFrom;
  const codes = listParam(params.get("codes"), CODES);
  const zones = listParam(params.get("tz"), ZONES);
  const countries = listParam(params.get("country"), COUNTRIES);
  const narrowed = codes.length < CODES.length || zones.length < ZONES.length || countries.length < COUNTRIES.length;
  const [filter, setFilter] = useState("");
  // A race card, or a horse opened from one (its own races open the race again).
  const [race, setRace] = useState<{ where: RaceWhere; result: boolean } | null>(null);
  const [horse, setHorse] = useState<{ name: string; code: IndexCode; card?: import("../../share/horseCardFacts").HorseCardFacts } | null>(null);
  const openRace = (meeting: Meeting, r: MeetingRace, result: boolean) => {
    if (!meeting.slug || r.number === null) return;
    setHorse(null);
    setRace({
      result,
      where: {
        date: meeting.date,
        code: meeting.raceCode,
        tz: meeting.timezone,
        track: meeting.slug,
        race: r.number,
        country: meeting.country ?? "us",
      },
    });
  };
  const query = `${queryFrom}|${queryTo}|${codes}|${zones}|${countries}`;
  const meetings = useTimedLoad(
    `meetings:${query}`,
    (signal) => formFav.meetings({ from: queryFrom, to: queryTo, codes, zones, countries }, signal),
    [query],
    MEETINGS_TIMEOUT_MS,
  );
  const data = meetings.data;
  const error = meetings.error;
  // Winners come from the index overview (one read, no extra race calls) and, once a card is open, that meeting's races.
  const overview = useTimedLoad(
    resultsMode ? "ff-overview-results" : "",
    (signal) => formFav.overview({}, signal),
    [resultsMode ? "results" : ""],
  );
  const knownWinners = useMemo(
    () => (resultsMode ? winnersFromOverview(overview.data?.results ?? []) : new Map<string, Winner>()),
    [resultsMode, overview.data],
  );

  const availableDates = useMemo(() => {
    const dates = new Set<string>();
    for (const meeting of data?.meetings ?? []) {
      if (meeting.date >= queryFrom && meeting.date <= queryTo) dates.add(meeting.date);
    }
    return [...dates].sort();
  }, [data, queryFrom, queryTo]);
  // Today stays off the results strip until the overview has an official result for it.
  // A failed overview still lists today, labeled, so a day is not hidden when the check could not run.
  const todayHasResult = (overview.data?.results ?? []).some((race) => race.date === today);
  const hideToday = resultsMode && !custom && !todayHasResult && !overview.error;
  const resultDates = hideToday ? availableDates.filter((date) => date !== today) : availableDates;
  // Until the list arrives, show the window we asked for. Afterward, show only dates that have meetings.
  const displayFrom = !custom && data ? (availableDates[0] ?? today) : queryFrom;
  const displayTo = !custom && data ? (availableDates[availableDates.length - 1] ?? displayFrom) : queryTo;
  const toCap = [max, shiftDate(displayFrom, MAX_SPAN - 1)].sort()[0];
  const multiDay = displayFrom !== displayTo;

  const rawDay = params.get("day");
  const pickedDay = resultsMode && isISODate(rawDay) && resultDates.includes(rawDay) ? rawDay : "";
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (data?.meetings ?? []).filter((m) => {
      if (hideToday && m.date === today) return false;
      if (pickedDay && m.date !== pickedDay) return false;
      return !q || (m.track ?? "").toLowerCase().includes(q);
    });
  }, [data, filter, pickedDay, hideToday, today]);
  const groups = useMemo(() => {
    const grouped = groupByDate(shown);
    if (!resultsMode) return grouped;
    return [...grouped].reverse().map((group) => ({ ...group, items: [...group.items].reverse() }));
  }, [shown, resultsMode]);

  const showEntries = () => set({ mode: "", from: "", to: "", day: "" });
  const showResults = () => set({ mode: "results", from: "", to: "", day: "" });
  const showAll = () => set({ from: "", to: "", day: "" });
  const showRecent = () => set({ from: "", to: "", day: "" });
  const setFrom = (value: string) => {
    if (!inWindow(value)) return;
    const cap = shiftDate(value, MAX_SPAN - 1);
    const keep = displayTo >= value && displayTo <= cap ? displayTo : value;
    set({ from: value, to: keep, day: "" });
  };
  const setTo = (value: string) => {
    if (!inWindow(value)) return;
    if (value < displayFrom) {
      set({ from: value, to: value, day: "" });
      return;
    }
    set({ from: displayFrom, to: value > toCap ? toCap : value, day: "" });
  };

  const rangeWords =
    displayFrom === displayTo ? `for ${dateLabel(displayFrom)}` : `from ${dateLabel(displayFrom)} through ${dateLabel(displayTo)}`;
  const earliest = resultsMode ? groups[groups.length - 1] : groups[0];
  const latest = resultsMode ? groups[0] : groups[groups.length - 1];
  const summary =
    groups.length === 0
      ? ""
      : groups.length === 1
        ? `${dateLabel(groups[0].date)} · ${shown.length} ${meetingWord(shown.length)}`
        : `${dateLabel(earliest.date, "short")} – ${dateLabel(latest.date, "short")} · ${shown.length} meetings`;
  const windowWords = `from ${dateLabel(queryFrom)} through ${dateLabel(queryTo)}`;

  return (
    <>
      <div className="cm-toolbar gx-glass sd-ff-toolbar">
        <div className="sd-ff-mode" role="group" aria-label="Entries or results">
          <div className="cm-seg">
            <button type="button" aria-pressed={!resultsMode} onClick={showEntries}>
              Entries
            </button>
            <button type="button" aria-pressed={resultsMode} onClick={showResults}>
              Results
            </button>
          </div>
        </div>
        {resultsMode && resultDates.length > 0 && (
          <div className="sd-ff-daystrip" role="group" aria-label="Result days">
            <button type="button" className="sd-ff-day-chip gx-glass" aria-pressed={!pickedDay} onClick={() => set({ day: "" })}>
              All days
            </button>
            {[...resultDates].reverse().map((date) => (
              <button
                key={date}
                type="button"
                className="sd-ff-day-chip gx-glass"
                aria-pressed={pickedDay === date}
                aria-label={dateLabel(date)}
                onClick={() => set({ day: date })}
              >
                {date === today ? "Today" : chipLabel(date)}
              </button>
            ))}
          </div>
        )}
        <div className="sd-ff-days">
          <label className="cm-select">
            <span>From</span>
            <input type="date" value={displayFrom} min={min} max={max} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="cm-select">
            <span>To</span>
            <input type="date" value={displayTo} min={displayFrom} max={toCap} onChange={(e) => setTo(e.target.value)} />
          </label>
          {multiDay && !resultsMode && (
            <button type="button" className="sd-ff-reset gx-glass" onClick={() => set({ from: displayFrom, to: displayFrom, day: "" })}>
              Single day
            </button>
          )}
          {custom && !resultsMode && (
            <button type="button" className="sd-ff-reset gx-glass" onClick={showAll}>
              All available
            </button>
          )}
          {custom && resultsMode && (
            <button type="button" className="sd-ff-reset gx-glass" onClick={showRecent}>
              Recent
            </button>
          )}
        </div>
        <Toggles label="Code" options={CODES} value={codes} onChange={(v) => set({ codes: listValue(v, CODES) })} />
        <Toggles label="Day by" options={ZONES} value={zones} onChange={(v) => set({ tz: listValue(v, ZONES) })} />
        <Toggles label="Country" options={COUNTRIES} value={countries} onChange={(v) => set({ country: listValue(v, COUNTRIES) })} />
        <label className="cm-search">
          <Icon.Search />
          <input
            type="search"
            value={filter}
            maxLength={60}
            placeholder="Filter tracks"
            aria-label="Filter tracks"
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
      </div>

      <LoadNotice loading={meetings.loading && !data} error={error} hasData={!!data} loadingText="Loading meetings…" onRetry={meetings.retry} />
      {!data ? null : (
        <>
          {savedRacingNote(data) && (
            <p className={`sd-saved gx-glass${data.stale ? " is-warn" : ""}`} role="status">
              {savedRacingNote(data)}
            </p>
          )}
          {data.partial && (
            <p className="cm-error" role="alert">
              Some meetings couldn't be loaded, so this list may be incomplete.{" "}
              <button type="button" className="cm-link" onClick={meetings.retry}>
                Try again
              </button>
            </p>
          )}
          {!shown.length ? (
            filter.trim() && (data.meetings?.length ?? 0) > 0 ? (
              <Empty title="No tracks match">
                <p>No meeting {rangeWords} includes “{filter.trim()}”. Clear the track filter, or try another name.</p>
              </Empty>
            ) : (
              <Empty title={custom ? "No meetings on these days" : narrowed ? "No meetings for this filter" : resultsMode ? "No meetings this week" : "No meetings listed yet"}>
                <p>
                  {custom
                    ? resultsMode
                      ? `Nothing is listed ${rangeWords}. Try another range, or show the recent week.`
                      : `Nothing is listed ${rangeWords}. Try another range, or show every upcoming day.`
                    : narrowed
                      ? `Nothing is listed ${windowWords} for this code, country, or time zone.`
                      : resultsMode
                        ? `Nothing is listed ${windowWords}. Pick an earlier From date, or switch to Entries.`
                        : `Nothing is listed from today through ${dateLabel(horizon)}. Check back closer to race day, or pick an earlier date.`}
                </p>
                {custom && !resultsMode && (
                  <button type="button" className="sd-ff-reset gx-glass" onClick={showAll}>
                    All available
                  </button>
                )}
                {custom && resultsMode && (
                  <button type="button" className="sd-ff-reset gx-glass" onClick={showRecent}>
                    Recent
                  </button>
                )}
              </Empty>
            )
          ) : (
            <section className="sd-list sd-ff-by-date" aria-label="Meetings by date">
              {groups.length > 1 && (
                <p className="sd-count" role="status">
                  {summary}
                </p>
              )}
              {groups.map((group) => {
                const id = `ff-day-${group.date}`;
                return (
                  <section key={group.date} className="sd-ff-day" aria-labelledby={id}>
                    <h2 className="sd-ff-day-head" id={id}>
                      <span>{dateLabel(group.date)}</span>
                      <span className="sd-ff-day-count">
                        {group.items.length} {meetingWord(group.items.length)}
                      </span>
                    </h2>
                    <div className="cm-grid sd-grid sd-ff-grid">
                      {group.items.map((m) => (
                        <div key={`${m.date}-${m.raceCode}-${m.country}-${m.slug}`}>
                          <MeetingCard meeting={m} known={knownWinners} resultsMode={resultsMode} onRace={(r, result) => openRace(m, r, result)} />
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </section>
          )}
        </>
      )}

      {race && (
        <RaceDialog
          key={`${race.where.date}|${race.where.track}|${race.where.race}|${race.where.code}|${race.result ? "result" : "form"}`}
          where={race.where}
          initialView={race.result ? "result" : "form"}
          onClose={() => setRace(null)}
          onStats={(t) => {
            setRace(null);
            onStats(t);
          }}
          onHorse={(h) => {
            setRace(null);
            setHorse(h);
          }}
        />
      )}
      {horse && (
        <HorseDialog
          name={horse.name}
          code={horse.code}
          card={horse.card}
          onClose={() => setHorse(null)}
          onRace={(where) => {
            setHorse(null);
            setRace({ where, result: false });
          }}
          extra={<AddToVirtualButton target={{ formfav: { name: horse.name, code: horse.code } }} name={horse.name} />}
        />
      )}
    </>
  );
}

function textField(raw: MeetingRace, keys: string[]): string | null {
  const row = raw as MeetingRace & Record<string, unknown>;
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function MeetingCard({
  meeting,
  known,
  resultsMode,
  onRace,
}: {
  meeting: Meeting;
  known: Map<string, Winner>;
  resultsMode: boolean;
  onRace: (r: MeetingRace, result: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [fetched, setFetched] = useState<Record<string, Winner | null>>({});
  const knownRef = useRef(known);
  knownRef.current = known;
  const liveTv = useLiveBroadcasts();
  const live = liveTv.forTrack(meeting.track ?? meeting.slug);
  const first = clock(meeting.races.find((r) => r.startTime)?.startTime ?? null);
  const listId = `ff-${meeting.date}-${meeting.raceCode}-${meeting.country}-${meeting.slug}`;
  const code = CODES.find((c) => c.value === meeting.raceCode)?.label;
  const surfaces = [...new Set(meeting.races.map((race) => textField(race, ["surface", "trackSurface", "track_surface"])).filter((value): value is string => !!value))];
  const keyFor = (number: number) => raceKey(meeting.date, meeting.raceCode, meeting.country ?? "", meeting.slug ?? "", number);
  const winnerOf = (race: MeetingRace): Winner | null => {
    if (race.number == null || !meeting.slug) return null;
    const key = keyFor(race.number);
    if (Object.prototype.hasOwnProperty.call(fetched, key)) return fetched[key];
    return known.get(key) ?? null;
  };
  const knownNames = meeting.races.map((race) => (race.number == null ? "" : known.get(keyFor(race.number))?.name ?? "")).join("|");

  useEffect(() => {
    if (!expanded || !resultsMode || !meeting.slug) return;
    let live = true;
    const ac = new AbortController();
    const pending: MeetingRace[] = [];
    const hydrate: Record<string, Winner | null> = {};
    for (const race of meeting.races) {
      if (race.number == null || !raceHasStarted(meeting, race)) continue;
      const key = raceKey(meeting.date, meeting.raceCode, meeting.country ?? "", meeting.slug, race.number);
      if (knownRef.current.has(key)) continue;
      if (fetchedWinners.has(key)) {
        hydrate[key] = fetchedWinners.get(key) ?? null;
        continue;
      }
      pending.push(race);
    }
    if (Object.keys(hydrate).length) setFetched((prev) => ({ ...prev, ...hydrate }));
    let index = 0;
    const worker = async () => {
      while (index < pending.length && live) {
        const race = pending[index++];
        if (race.number == null || !meeting.slug) continue;
        const key = raceKey(meeting.date, meeting.raceCode, meeting.country ?? "", meeting.slug, race.number);
        try {
          const detail = await formFav.race(
            {
              date: meeting.date,
              code: meeting.raceCode,
              tz: meeting.timezone,
              track: meeting.slug,
              race: race.number,
              country: meeting.country ?? "us",
            },
            ac.signal,
          );
          const winner = winnerFromPlacings(detail.results?.placings);
          fetchedWinners.set(key, winner);
          if (live) setFetched((prev) => ({ ...prev, [key]: winner }));
        } catch {
          if (ac.signal.aborted) return;
        }
      }
    };
    for (let i = 0; i < Math.min(3, pending.length); i++) void worker();
    return () => {
      live = false;
      ac.abort();
    };
  }, [expanded, resultsMode, meeting, knownNames]);

  const winners = meeting.races.map(winnerOf).filter((winner): winner is Winner => !!winner);
  return (
    <div className="sd-card sd-ff-meeting gx-glass">
      <div className={`sd-ff-meeting-head${expanded ? " is-open" : ""}${live ? " has-live" : ""}`}>
        <div className="sd-ff-meeting-main">
          <button
            type="button"
            className="sd-ff-meeting-toggle"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => setExpanded((x) => !x)}
          >
            <span className="sd-ff-kicker">{regionName(meeting.country)}</span>
            <strong className="sd-title">{meeting.track ?? meeting.slug}</strong>
            {meeting.abandoned && <span className="sd-pill is-off">Abandoned</span>}
          </button>
          {live ? <LiveTvPill broadcast={live} className="sd-ff-live" /> : null}
        </div>
        <div className="sd-ff-head-side">
          {first && <span className="sd-time sd-num">{first}</span>}
          <button
            type="button"
            className="sd-ff-chevron-btn"
            aria-expanded={expanded}
            aria-controls={listId}
            aria-label={expanded ? `Hide ${meeting.track ?? meeting.slug} races` : `Show ${meeting.track ?? meeting.slug} races`}
            onClick={() => setExpanded((x) => !x)}
          >
            <span className="sd-ff-chevron" aria-hidden="true">
              <Icon.Right />
            </span>
          </button>
        </div>
        <button type="button" className="sd-ff-meeting-facts" aria-expanded={expanded} aria-controls={listId} onClick={() => setExpanded((x) => !x)}>
          <span className="sd-facts">
            {meeting.races.length} {meeting.races.length === 1 ? "race" : "races"}
            {code && ` · ${code}`}
            {surfaces.length > 0 && ` · ${surfaces.join(" · ")}`}
          </span>
        </button>
      </div>
      {winners.length > 0 && (
        <button
          type="button"
          className="sd-ff-meeting-winner"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((x) => !x)}
        >
          <WinnerMark name={winners[0].name} count={winners.length} />
        </button>
      )}
      {expanded && (
        <ul className="sd-ff-races" id={listId}>
          {meeting.races.map((r) => {
            const winner = winnerOf(r);
            return (
            <li key={r.number} className="sd-ff-race">
              <div className="sd-ff-race-card">
                <button
                  type="button"
                  className="sd-ff-race-open"
                  onClick={() => onRace(r, openOnResult(resultsMode, meeting, r, winner))}
                  disabled={r.number === null}
                >
                  <span className="sd-ff-rno">R{r.number}</span>
                  <span className="sd-ff-rmain">
                    <span className="sd-ff-rname">{r.name ?? `Race ${r.number}`}</span>
                    <small className="sd-num">
                      {[clock(r.startTime), usDistance(r.distance), textField(r, ["surface", "trackSurface", "track_surface"]), r.raceClass]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                    {winner && <WinnerMark name={winner.name} count={1} />}
                  </span>
                  {r.abandoned && <span className="sd-pill is-off">Abandoned</span>}
                  <span className="sd-ff-go" aria-hidden="true">
                    <Icon.Right />
                  </span>
                </button>
                <div className="sd-ff-race-foot">
                  <RaceMoneyPills race={r} />
                  {meeting.track && r.number != null && r.number >= 1 ? (
                    <AiLaunch
                      briefing
                      tool="race-briefing"
                      label="AI Race Briefing"
                      prefill={{
                        race: r.name ?? "",
                        raceNumber: String(r.number),
                        track: meeting.track,
                        date: meeting.date,
                        distance: r.distance ?? "",
                        raceClass: r.raceClass ?? "",
                        surface: textField(r, ["surface", "trackSurface", "track_surface"]) ?? "",
                        runners: r.runners != null ? String(r.runners) : "",
                        source: "entries-results",
                      }}
                    />
                  ) : null}
                </div>
              </div>
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

