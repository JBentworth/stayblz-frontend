import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Empty, Icon, Skeletons } from "../community/ui";
import { dateLabel, isISODate, shiftDate, todayISO } from "../racing/format";
import { errorText } from "./detail";
import LoadNotice from "../load/LoadNotice";
import { MEETINGS_TIMEOUT_MS, useTimedLoad } from "../load/useTimedLoad";
import { formFav, type IndexCode, type Meeting, type MeetingRace, type RaceDetail, type RaceWhere } from "./formfavApi";
import { useFeatureGate } from "../../features/flags";
import {
  MEETING_SEARCH_PLACEHOLDER,
  dayPillLabel,
  filterMeetingRaces,
  meetingMatches,
  raceConditions,
  raceKey,
  raceWagers,
  wagerParts,
} from "./meetingSearch";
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
  MIN_DAYS,
  ZONES,
  meetingWindow,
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

/** Latest day one search can include from today. The server allows maxSpan days, and nothing past maxDays. */
function upcomingEnd(day: string, maxDays: number, maxSpan: number) {
  return [shiftDate(day, maxDays), shiftDate(day, maxSpan - 1)].sort()[0];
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

function MeetingsView({
  params,
  set,
  onStats,
}: {
  params: URLSearchParams;
  set: (values: Record<string, string>) => void;
  onStats: (t: StatsTarget) => void;
}) {
  const features = useFeatureGate();
  const { maxDays, maxSpan } = meetingWindow(features.flags.entriesAhead);
  const today = todayISO();
  const min = shiftDate(today, MIN_DAYS);
  const max = shiftDate(today, maxDays);
  const horizon = upcomingEnd(today, maxDays, maxSpan);
  const inWindow = (v: string | null): v is string => isISODate(v) && v >= min && v <= max;
  const rawFrom = params.get("from");
  const rawTo = params.get("to");
  // No from/to in the address means every upcoming day the search can cover. A chosen date, including today, stays put.
  const custom = inWindow(rawFrom) || inWindow(rawTo);
  const queryFrom = !custom ? today : inWindow(rawFrom) ? rawFrom : today;
  const queryCap = [max, shiftDate(queryFrom, maxSpan - 1)].sort()[0];
  const queryTo = !custom ? horizon : inWindow(rawTo) && rawTo >= queryFrom && rawTo <= queryCap ? rawTo : queryFrom;
  const codes = listParam(params.get("codes"), CODES);
  const zones = listParam(params.get("tz"), ZONES);
  const countries = listParam(params.get("country"), COUNTRIES);
  const narrowed = codes.length < CODES.length || zones.length < ZONES.length || countries.length < COUNTRIES.length;
  const [filter, setFilter] = useState("");
  const [raceCards, setRaceCards] = useState<Map<string, RaceDetail>>(new Map());
  const [searchingCards, setSearchingCards] = useState(false);
  // A race card, or a horse opened from one (its own races open the race again).
  const [race, setRace] = useState<RaceWhere | null>(null);
  const [horse, setHorse] = useState<{ name: string; code: IndexCode; card?: import("../../share/horseCardFacts").HorseCardFacts } | null>(null);
  const openRace = (meeting: Meeting, r: MeetingRace) => {
    if (!meeting.slug || r.number === null) return;
    setHorse(null);
    setRace({
      date: meeting.date,
      code: meeting.raceCode,
      tz: meeting.timezone,
      track: meeting.slug,
      race: r.number,
      country: meeting.country ?? "us",
    });
  };
  const query = `${queryFrom}|${queryTo}|${codes}|${zones}|${countries}|${maxDays}`;
  const meetings = useTimedLoad(
    `meetings:${query}`,
    (signal) => formFav.meetings({ from: queryFrom, to: queryTo, codes, zones, countries }, signal),
    [query, features.ready],
    MEETINGS_TIMEOUT_MS,
  );
  const data = meetings.data;
  const error = meetings.error;

  const availableDates = useMemo(() => {
    const dates = new Set<string>();
    for (const meeting of data?.meetings ?? []) {
      if (meeting.date >= queryFrom && meeting.date <= queryTo) dates.add(meeting.date);
    }
    return [...dates].sort();
  }, [data, queryFrom, queryTo]);
  // Until the list arrives, show the window we asked for. Afterward, show only dates that have meetings.
  const displayFrom = !custom && data ? (availableDates[0] ?? today) : queryFrom;
  const displayTo = !custom && data ? (availableDates[availableDates.length - 1] ?? displayFrom) : queryTo;
  const toCap = [max, shiftDate(displayFrom, maxSpan - 1)].sort()[0];
  const multiDay = displayFrom !== displayTo;
  const dayChoices = useMemo(() => {
    const counts = new Map<string, number>();
    for (const meeting of data?.meetings ?? []) {
      if (meeting.date < today || meeting.date > horizon) continue;
      counts.set(meeting.date, (counts.get(meeting.date) ?? 0) + 1);
    }
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [data, horizon, today]);

  useEffect(() => {
    const needle = filter.trim();
    const rows = data?.meetings ?? [];
    if (needle.length < 2 || !rows.length) {
      setSearchingCards(false);
      return;
    }
    let gone = false;
    const missing = rows.flatMap((meeting) =>
      meeting.races
        .filter((race) => race.number != null && meeting.slug)
        .map((race) => ({ meeting, race })),
    );
    setSearchingCards(true);
    const controller = new AbortController();
    void (async () => {
      const next = new Map<string, RaceDetail>();
      for (let i = 0; i < missing.length; i += 4) {
        const batch = missing.slice(i, i + 4);
        const loaded = await Promise.all(
          batch.map(async ({ meeting, race }) => {
            try {
              const detail = await formFav.race(
                {
                  date: meeting.date,
                  code: meeting.raceCode,
                  tz: meeting.timezone,
                  track: meeting.slug!,
                  race: race.number!,
                  country: meeting.country ?? "us",
                },
                controller.signal,
              );
              return [raceKey(meeting, race), detail] as const;
            } catch {
              return null;
            }
          }),
        );
        if (gone) return;
        for (const row of loaded) if (row) next.set(row[0], row[1]);
        setRaceCards(new Map(next));
      }
      if (!gone) setSearchingCards(false);
    })();
    return () => {
      gone = true;
      controller.abort();
    };
  }, [data, filter]);

  const shown = useMemo(() => {
    const q = filter.trim();
    return (data?.meetings ?? []).filter((meeting) => meetingMatches(meeting, q, raceCards));
  }, [data, filter, raceCards]);
  const groups = useMemo(() => groupByDate(shown), [shown]);

  const showAll = () => set({ from: "", to: "" });
  const setFrom = (value: string) => {
    if (!inWindow(value)) return;
    const cap = shiftDate(value, maxSpan - 1);
    const keep = displayTo >= value && displayTo <= cap ? displayTo : value;
    set({ from: value, to: keep });
  };
  const setTo = (value: string) => {
    if (!inWindow(value)) return;
    if (value < displayFrom) {
      set({ from: value, to: value });
      return;
    }
    set({ from: displayFrom, to: value > toCap ? toCap : value });
  };

  const rangeWords =
    displayFrom === displayTo ? `for ${dateLabel(displayFrom)}` : `from ${dateLabel(displayFrom)} through ${dateLabel(displayTo)}`;
  const summary =
    groups.length === 0
      ? ""
      : groups.length === 1
        ? `${dateLabel(groups[0].date)} · ${shown.length} ${meetingWord(shown.length)}`
        : `${dateLabel(groups[0].date, "short")} – ${dateLabel(groups[groups.length - 1].date, "short")} · ${shown.length} meetings`;

  if (!features.ready) return <Skeletons kind="card" count={6} />;

  return (
    <>
      <div className="cm-toolbar gx-glass sd-ff-toolbar">
        {dayChoices.length ? (
          <div className="sd-ff-pills" role="list" aria-label="Upcoming race days">
            {dayChoices.map(([date, count]) => {
              const on = displayFrom === date && displayTo === date;
              return (
                <button
                  key={date}
                  type="button"
                  className={`sd-ff-pill${on ? " is-on" : ""}`}
                  aria-pressed={on}
                  onClick={() => set({ from: date, to: date })}
                >
                  {dayPillLabel(date, today, count)}
                </button>
              );
            })}
          </div>
        ) : null}
        <div className="sd-ff-days">
          <label className="cm-select">
            <span>From</span>
            <input type="date" value={displayFrom} min={min} max={max} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="cm-select">
            <span>To</span>
            <input type="date" value={displayTo} min={displayFrom} max={toCap} onChange={(e) => setTo(e.target.value)} />
          </label>
          {multiDay && (
            <button type="button" className="sd-ff-reset gx-glass" onClick={() => set({ from: displayFrom, to: displayFrom })}>
              Single day
            </button>
          )}
          {custom && (
            <button type="button" className="sd-ff-reset gx-glass" onClick={showAll}>
              All available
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
            placeholder={MEETING_SEARCH_PLACEHOLDER}
            aria-label={MEETING_SEARCH_PLACEHOLDER}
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
          {searchingCards ? <p className="sd-muted" role="status">Searching race cards…</p> : null}
          {!shown.length ? (
            filter.trim() && (data.meetings?.length ?? 0) > 0 ? (
              <Empty title="No matches">
                <p>No meeting {rangeWords} includes “{filter.trim()}”. Clear the search, or try a track, horse, jockey, or trainer.</p>
              </Empty>
            ) : (
              <Empty title={custom ? "No meetings on these days" : narrowed ? "No meetings for this filter" : "No meetings listed yet"}>
                <p>
                  {custom
                    ? `Nothing is listed ${rangeWords}. Try another range, or show every upcoming day.`
                    : narrowed
                      ? `Nothing is listed from today through ${dateLabel(horizon)} for this code, country, or time zone.`
                      : `Nothing is listed from today through ${dateLabel(horizon)}. Check back closer to race day, or pick an earlier date.`}
                </p>
                {custom && (
                  <button type="button" className="sd-ff-reset gx-glass" onClick={showAll}>
                    All available
                  </button>
                )}
              </Empty>
            )
          ) : (
            <section className="sd-list sd-ff-by-date" aria-label="Meetings by date">
              <p className="sd-count" role="status">
                {summary}
              </p>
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
                          <MeetingCard meeting={m} query={filter} details={raceCards} onRace={(r) => openRace(m, r)} />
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
          where={race}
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
            setRace(where);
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
  query,
  details,
  onRace,
}: {
  meeting: Meeting;
  query: string;
  details: Map<string, RaceDetail>;
  onRace: (r: MeetingRace) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const races = filterMeetingRaces(meeting, query, details);
  useEffect(() => {
    if (query.trim()) setExpanded(true);
  }, [query]);
  const liveTv = useLiveBroadcasts();
  const live = liveTv.forTrack(meeting.track ?? meeting.slug);
  const first = clock(meeting.races.find((r) => r.startTime)?.startTime ?? null);
  const listId = `ff-${meeting.date}-${meeting.raceCode}-${meeting.country}-${meeting.slug}`;
  const code = CODES.find((c) => c.value === meeting.raceCode)?.label;
  const surfaces = [...new Set(meeting.races.map((race) => textField(race, ["surface", "trackSurface", "track_surface"])).filter((value): value is string => !!value))];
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
            <span className="sd-facts">
              {meeting.races.length} {meeting.races.length === 1 ? "race" : "races"}
              {code && ` · ${code}`}
              {surfaces.length > 0 && ` · ${surfaces.join(" · ")}`}
            </span>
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
      </div>
      {expanded && (
        <ul className="sd-ff-races" id={listId}>
          {races.map((r) => (
            <li key={r.number} className="sd-ff-race">
              <div className="sd-ff-race-card">
                <button type="button" className="sd-ff-race-open" onClick={() => onRace(r)} disabled={r.number === null}>
                  <span className="sd-ff-rno">R{r.number}</span>
                  <span className="sd-ff-rmain">
                    <span className="sd-ff-rname">{r.name ?? `Race ${r.number}`}</span>
                    <small className="sd-num">
                      {[clock(r.startTime), usDistance(r.distance), textField(r, ["surface", "trackSurface", "track_surface"]), r.raceClass]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                    {raceConditions(r) ? <small className="sd-ff-conditions">{raceConditions(r)}</small> : null}
                    {wagerParts(raceWagers(r)).length ? (
                      <span className="sd-ff-wagers">
                        {wagerParts(raceWagers(r)).map((part) => (
                          <span key={part} className="sd-ff-wager">{part}</span>
                        ))}
                      </span>
                    ) : null}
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
          ))}
        </ul>
      )}
    </div>
  );
}

