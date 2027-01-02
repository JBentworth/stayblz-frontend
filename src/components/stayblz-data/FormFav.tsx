import { restoreWindowScroll } from "./scrollRestore";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Empty, Icon } from "../community/ui";
import { dateLabel, isISODate, shiftDate, todayISO } from "../racing/format";
import { errorText } from "./detail";
import LoadNotice from "../load/LoadNotice";
import { useAuth } from "../../auth";
import { MEETINGS_TIMEOUT_MS, useTimedLoad } from "../load/useTimedLoad";
import {
  STAYBLZ_DATA_FEATURE_WAIT_MS,
  STAYBLZ_DATA_PAGE_TIMEOUT_MS,
  STAYBLZ_DATA_SLOW_RETRY_MS,
  meetingsLoadKey,
  showMeetingsLoading,
} from "./stayblzDataLoad";
import { cachedRaceDetail, formFav, type IndexCode, type Meeting, type MeetingRace, type RaceDetail, type RaceWhere } from "./formfavApi";
import { normalizeMeetingsPayload } from "./normalizeMeetings";
import { useFeatureGate } from "../../features/flags";
import { trackSlugFromName } from "../../nominations/trackMedia";
import {
  MEETING_SEARCH_PLACEHOLDER,
  dayPillLabel,
  filterMeetingRaces,
  meetingHasRaces,
  meetingMatches,
  raceConditions,
  raceKey,
  raceRowMeta,
  raceWagers,
  wagerParts,
} from "./meetingSearch";
import { RaceDialog, StatsDialog } from "./formfavDialogs";
import { HorseDialog, HorsesView, PeopleView } from "./FormFavLists";
import AddToVirtualButton from "../virtual/AddToVirtualButton";
import { RaceMoneyPills } from "./RaceMoneyPills";
import AiLaunch from "../../ai/AiLaunch";
import RacePicker from "../../ai/RacePicker";
import "../../ai/ai.css";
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

/** Browser Back can change the address before React Router's search params catch up. */
function useLiveSearchParams() {
  const [routerParams, setParams] = useSearchParams();
  const [popTick, setPopTick] = useState(0);
  useEffect(() => {
    const sync = () => setPopTick((n) => n + 1);
    window.addEventListener("popstate", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("pageshow", sync);
    };
  }, []);
  const search = typeof window === "undefined" ? routerParams.toString() : window.location.search.replace(/^\?/, "");
  const params = useMemo(() => new URLSearchParams(search), [search, routerParams, popTick]);
  return [params, setParams] as const;
}

function raceTabFromSearch(params: URLSearchParams): "form" | "predictions" | "result" | "briefing" {
  if (params.get("briefing") === "1") return "briefing";
  const tab = params.get("raceTab");
  if (tab === "predictions" || tab === "result" || tab === "briefing") return tab;
  return "form";
}

export default function FormFav({ view }: { view: View }) {
  const { restoring } = useAuth();
  const [params, setParams] = useLiveSearchParams();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [statusError, setStatusError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [stats, setStats] = useState<StatsTarget | null>(null);

  useEffect(() => {
    if (restoring) return;
    let live = true;
    const controller = new AbortController();
    setStatusError("");
    formFav
      .status(attempt > 0, controller.signal)
      .then((s) => live && setEnabled(s.enabled))
      .catch((e) => {
        if (!live || controller.signal.aborted) return;
        setStatusError(errorText(e, "Stayblz Racing Data couldn't be reached."));
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [attempt, restoring]);

  const set = (values: Record<string, string>, options?: { replace?: boolean; state?: unknown }) => {
    // React Router's functional updater still receives the params from this render, not the live address.
    const current = new URLSearchParams(window.location.search);
    const next = new URLSearchParams(current);
    for (const [k, v] of Object.entries(values)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (next.toString() === current.toString()) return;
    setParams(next, { replace: options?.replace ?? true, state: options?.state });
  };

  return (
    <div className="sd-ff">
      {statusError ? (
        <div className="cm-error" role="alert">
          {statusError}{" "}
          <button type="button" className="cm-link" onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </button>
        </div>
      ) : null}
      {enabled === false && (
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

function meetingCountry(country: unknown) {
  const value = (typeof country === "string" ? country : "").trim().toLowerCase();
  if (value === "usa" || value === "us") return "us";
  if (value === "can" || value === "ca") return "ca";
  return value;
}

function meetingInCountries(meeting: Meeting, countries: string[]) {
  const country = meetingCountry(meeting.country);
  if (!country) return countries.length === 2;
  return countries.includes(country);
}

function meetingPanelKey(meeting: Meeting) {
  return `${meeting.date}-${meeting.raceCode}-${meeting.country}-${meeting.slug}`;
}

/** Meeting named by the current address: `meeting`, `raceId`, or a track/date deep link. */
function meetingFromSearch(
  meetings: Meeting[],
  urlMeetingKey: string | null,
  urlRaceId: string,
  linkTrack: string,
  linkDate: string | null,
) {
  return (
    meetings.find((item) => {
      if (linkTrack) {
        const slug = (item.slug ?? "").toLowerCase();
        const name = (item.track ?? "").toLowerCase();
        const trackMatch = slug === linkTrack || name === linkTrack || trackSlugFromName(item.track ?? "") === linkTrack;
        if (trackMatch && (!linkDate || item.date === linkDate)) return true;
      }
      if (urlMeetingKey && meetingPanelKey(item) === urlMeetingKey) return true;
      if (urlRaceId) {
        const races = Array.isArray(item.races) ? item.races : [];
        if (races.some((row) => String((row as { id?: string; raceId?: string }).id ?? (row as { raceId?: string }).raceId ?? "") === urlRaceId))
          return true;
      }
      return false;
    }) ?? null
  );
}

/** Date prefix of `?meeting=2026-12-31-gallops-us-belmont-park`. */
function urlMeetingDate(key: string | null) {
  const day = (key ?? "").slice(0, 10);
  return isISODate(day) ? day : null;
}

/** Race cards already opened in this session. Search can use them without requesting the rest of the card. */
function cachedMeetingCards(meetings: Meeting[]) {
  const details = new Map<string, RaceDetail>();
  for (const meeting of meetings) {
    if (!meeting.slug || !Array.isArray(meeting.races)) continue;
    for (const race of meeting.races) {
      if (!race || race.number == null) continue;
      const detail = cachedRaceDetail({
        date: meeting.date,
        code: meeting.raceCode,
        tz: meeting.timezone,
        track: meeting.slug,
        race: race.number,
        country: meeting.country ?? "us",
      });
      if (detail) details.set(raceKey(meeting, race), detail);
    }
  }
  return details;
}

function MeetingsView({
  params,
  set,
  onStats,
}: {
  params: URLSearchParams;
  set: (values: Record<string, string>, options?: { replace?: boolean; state?: unknown }) => void;
  onStats: (t: StatsTarget) => void;
}) {
  const navigate = useNavigate();
  const { restoring, retryRestore } = useAuth();
  const features = useFeatureGate();
  const [featuresFallbackReady, setFeaturesFallbackReady] = useState(false);
  useEffect(() => {
    if (features.ready || features.settled || restoring) return;
    const timer = window.setTimeout(() => setFeaturesFallbackReady(true), STAYBLZ_DATA_FEATURE_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [features.ready, features.settled, restoring]);
  const featuresUsable = features.ready || features.settled;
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
  const linkedDate = urlMeetingDate(params.get("meeting")) ?? (isISODate(params.get("date")) ? params.get("date") : null);
  const queryFrom = !custom
    ? linkedDate && inWindow(linkedDate) && linkedDate < today
      ? linkedDate
      : today
    : inWindow(rawFrom)
      ? rawFrom
      : today;
  const queryCap = [max, shiftDate(queryFrom, maxSpan - 1)].sort()[0];
  const queryTo = !custom
    ? horizon
    : inWindow(rawTo) && rawTo >= queryFrom && rawTo <= queryCap
      ? rawTo
      : queryFrom;
  const codes = listParam(params.get("codes"), CODES);
  const zones = listParam(params.get("tz"), ZONES);
  const countries = listParam(params.get("country"), COUNTRIES);
  const narrowed = codes.length < CODES.length || zones.length < ZONES.length || countries.length < COUNTRIES.length;
  const [filter, setFilter] = useState("");
  const [horse, setHorse] = useState<{ name: string; code: IndexCode; card?: import("../../share/horseCardFacts").HorseCardFacts } | null>(null);
  const urlMeetingKey = params.get("meeting") || params.get("meetingId");
  const urlRace = params.get("race");
  const urlRaceId = (params.get("raceId") ?? "").trim();
  const urlBriefing = params.get("briefing") === "1" || params.get("raceTab") === "briefing";
  const raceView = raceTabFromSearch(params);
  const [autoMeetingKey, setAutoMeetingKey] = useState<string | null>(null);
  const listScrollRef = useRef<number | null>(null);
  const wasMeetingOpenRef = useRef(false);
  const pushedMeetingRef = useRef(false);
  const raceWhere = (meeting: Meeting, r: MeetingRace): RaceWhere | null => {
    if (!meeting.slug || r.number === null) return null;
    return {
      date: meeting.date,
      code: meeting.raceCode,
      tz: meeting.timezone,
      track: meeting.slug,
      race: r.number,
      country: meeting.country ?? "us",
    };
  };
  const prefetchRace = (meeting: Meeting, r: MeetingRace) => {
    const where = raceWhere(meeting, r);
    if (where) formFav.prefetchRace(where);
  };
  const openMeetingPanel = (meeting: Meeting) => {
    listScrollRef.current = window.scrollY;
    pushedMeetingRef.current = true;
    setAutoMeetingKey(null);
    set({ meeting: meetingPanelKey(meeting), race: "", raceId: "", briefing: "", raceTab: "" }, { replace: false });
  };
  const closeMeetingPanel = () => {
    setAutoMeetingKey(null);
    if (pushedMeetingRef.current) {
      pushedMeetingRef.current = false;
      navigate(-1);
      return;
    }
    set({ meeting: "", meetingId: "", race: "", raceId: "", track: "", date: "", briefing: "", raceTab: "", horse: "" }, { replace: true });
  };
  const openRace = (meeting: Meeting, r: MeetingRace, pushHistory = true, briefing = false) => {
    const where = raceWhere(meeting, r);
    if (!where) return;
    formFav.prefetchRace(where);
    setHorse(null);
    const next: Record<string, string> = {
      meeting: meetingPanelKey(meeting),
      race: String(where.race),
      briefing: briefing ? "1" : "",
      raceTab: "",
    };
    set(next, { replace: !pushHistory, state: pushHistory ? { stayblzRaceDialog: true } : undefined });
  };
  const raceDialogHistoryState = () => {
    const historyState = window.history.state as { usr?: { stayblzRaceDialog?: boolean } | null } | null;
    return historyState?.usr?.stayblzRaceDialog ? { stayblzRaceDialog: true } : undefined;
  };
  const closeRace = () => {
    if (raceDialogHistoryState()) {
      navigate(-1);
      return;
    }
    const deepLinked = Boolean((params.get("track") ?? "").trim() || (params.get("raceId") ?? "").trim() || ((params.get("date") ?? "").trim() && !params.get("meeting")));
    set(
      {
        race: "",
        raceId: "",
        briefing: "",
        raceTab: "",
        horse: "",
        ...(deepLinked ? { track: "", date: "", meeting: "", meetingId: "" } : {}),
      },
      { replace: true },
    );
  };
  const query = `${queryFrom}|${queryTo}|${codes}|${zones}|${countries}|${maxDays}`;
  const loadKey = meetingsLoadKey(query, restoring, featuresUsable, featuresFallbackReady);
  const meetings = useTimedLoad(
    loadKey,
    (signal, meta) => formFav.meetings({ from: queryFrom, to: queryTo, codes, zones, countries }, signal, meta.retry),
    [query, loadKey],
    MEETINGS_TIMEOUT_MS,
  );
  const data = meetings.data ? normalizeMeetingsPayload(meetings.data) : null;
  const linkTrack = (params.get("track") ?? "").trim().toLowerCase();
  const linkRace = Number(params.get("race"));
  const linkDate = params.get("date");
  const briefingNeedsPick = urlBriefing && !urlRace && !linkTrack && !urlMeetingKey && !urlRaceId && !(Number.isInteger(linkRace) && linkRace > 0);
  const linkedMeeting = data
    ? meetingFromSearch(Array.isArray(data.meetings) ? data.meetings : [], urlMeetingKey, urlRaceId, linkTrack, linkDate)
    : null;
  const linkedMeetingKey =
    linkedMeeting && (urlMeetingKey || urlRaceId || linkTrack) && !(linkDate && linkedMeeting.date !== linkDate && !urlMeetingKey && !urlRaceId)
      ? meetingPanelKey(linkedMeeting)
      : null;
  const openMeetingKey = (linkTrack && linkedMeetingKey) || urlMeetingKey || linkedMeetingKey || autoMeetingKey;
  const error = meetings.error;

  const countryMeetings = useMemo(
    () => (data?.meetings ?? []).filter((meeting) => meetingInCountries(meeting, countries)),
    [data, countries],
  );
  const availableDates = useMemo(() => {
    const dates = new Set<string>();
    for (const meeting of countryMeetings) {
      if (!meetingHasRaces(meeting)) continue;
      if (meeting.date >= queryFrom && meeting.date <= queryTo) dates.add(meeting.date);
    }
    return [...dates].sort();
  }, [countryMeetings, queryFrom, queryTo]);
  // Until the list arrives, show the window we asked for. Afterward, show only dates that have meetings.
  const displayFrom = !custom && data ? (availableDates[0] ?? today) : queryFrom;
  const displayTo = !custom && data ? (availableDates[availableDates.length - 1] ?? displayFrom) : queryTo;
  const toCap = [max, shiftDate(displayFrom, maxSpan - 1)].sort()[0];
  const multiDay = displayFrom !== displayTo;
  const dayChoices = useMemo(() => {
    const counts = new Map<string, number>();
    for (const meeting of countryMeetings) {
      if (!meetingHasRaces(meeting)) continue;
      if (meeting.date < today || meeting.date > horizon) continue;
      counts.set(meeting.date, (counts.get(meeting.date) ?? 0) + 1);
    }
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [countryMeetings, horizon, today]);

  const raceCards = useMemo(() => cachedMeetingCards(countryMeetings), [countryMeetings, filter]);
  const shown = useMemo(() => {
    const q = filter.trim();
    return countryMeetings.filter(
      (meeting) =>
        meeting.date >= displayFrom &&
        meeting.date <= displayTo &&
        meetingHasRaces(meeting) &&
        meetingMatches(meeting, q, raceCards),
    );
  }, [countryMeetings, filter, raceCards, displayFrom, displayTo]);
  const groups = useMemo(() => groupByDate(shown), [shown]);
  const openMeeting = shown.find((meeting) => meetingPanelKey(meeting) === openMeetingKey) ?? linkedMeeting;
  const race = (() => {
    if (!openMeeting) return null;
    const races = Array.isArray(openMeeting.races) ? openMeeting.races : [];
    const byId = urlRaceId
      ? races.find((item) => String((item as { id?: string; raceId?: string }).id ?? (item as { raceId?: string }).raceId ?? "") === urlRaceId)
      : undefined;
    const raceNumber = Number(urlRace);
    const byNumber = Number.isInteger(raceNumber) && raceNumber > 0 ? races.find((item) => item.number === raceNumber) : undefined;
    const chosen =
      byId ??
      byNumber ??
      (urlBriefing && linkTrack && !(Number.isInteger(raceNumber) && raceNumber > 0) ? races.find((item) => item.number != null) : undefined);
    return chosen ? raceWhere(openMeeting, chosen) : null;
  })();
  const raceCard = openMeeting
    ? (Array.isArray(openMeeting.races) ? openMeeting.races : []).map((item) => item.number).filter((n): n is number => n !== null)
    : undefined;
  useEffect(() => {
    if (!data || meetings.loading) return;
    if (urlMeetingKey && !openMeeting) {
      pushedMeetingRef.current = false;
      set({ meeting: "", race: "" }, { replace: true });
    } else if (autoMeetingKey && !openMeeting) {
      setAutoMeetingKey(null);
    }
  }, [data, meetings.loading, openMeeting, urlMeetingKey, autoMeetingKey]);
  useEffect(() => {
    if (!filter.trim()) {
      if (autoMeetingKey) setAutoMeetingKey(null);
      return;
    }
    if (!urlMeetingKey && shown.length === 1) setAutoMeetingKey(meetingPanelKey(shown[0]));
    else if (autoMeetingKey && !shown.some((meeting) => meetingPanelKey(meeting) === autoMeetingKey)) setAutoMeetingKey(null);
  }, [filter, shown, urlMeetingKey, autoMeetingKey]);
  useEffect(() => {
    if (openMeetingKey && !wasMeetingOpenRef.current) {
      wasMeetingOpenRef.current = true;
      window.scrollTo(0, 0);
      return;
    }
    if (!openMeetingKey && wasMeetingOpenRef.current) {
      wasMeetingOpenRef.current = false;
      pushedMeetingRef.current = false;
      const saved = listScrollRef.current;
      if (saved != null) {
        listScrollRef.current = null;
        return restoreWindowScroll(saved);
      }
    }
  }, [openMeetingKey]);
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
    // Keep the chosen From. A To past the span cap stays on the last day that range can cover.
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

  const isLoadingMeetings = showMeetingsLoading(
    restoring,
    featuresUsable,
    featuresFallbackReady,
    meetings.loading,
    !!data,
    !!error,
  );
  const [pageTimedOut, setPageTimedOut] = useState(false);
  useEffect(() => {
    if (!isLoadingMeetings || data) {
      setPageTimedOut(false);
      return;
    }
    const timer = window.setTimeout(() => setPageTimedOut(true), STAYBLZ_DATA_PAGE_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [isLoadingMeetings, data, query, restoring]);
  const loadErrorMessage = pageTimedOut
    ? "This is taking too long to load."
    : restoring || (!featuresUsable && !featuresFallbackReady)
      ? ""
      : error;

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

      {pageTimedOut && !data ? (
        <div className="gx-load gx-glass" role="alert">
          <p>This is taking too long to load.</p>
          <button
            type="button"
            className="gx-load-retry"
            onClick={() => {
              setPageTimedOut(false);
              if (restoring) retryRestore();
              meetings.retry();
            }}
          >
            Retry
          </button>
        </div>
      ) : (
        <LoadNotice
          loading={isLoadingMeetings}
          error={loadErrorMessage}
          hasData={!!data}
          loadingText="Loading meetings…"
          slowAfterMs={STAYBLZ_DATA_SLOW_RETRY_MS}
          slowText="Still loading meetings…"
          onRetry={() => {
            if (restoring) retryRestore();
            meetings.retry();
          }}
        />
      )}
      {briefingNeedsPick ? (
        <section className="gx-glass" aria-labelledby="briefing-race-picker">
          <h2 id="briefing-race-picker">Pick a race to brief</h2>
          <p>Choose a published race. Stayblz opens that race on the Briefing tab.</p>
          <RacePicker
            onPick={(choice) =>
              set(
                {
                  track: choice.track ?? "",
                  race: choice.raceNumber ?? "",
                  date: choice.date ?? "",
                  briefing: "1",
                },
                { replace: true },
              )
            }
          />
        </section>
      ) : null}
      {!data || briefingNeedsPick ? null : (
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
          ) : openMeeting ? (
            <MeetingRacePanel
              meeting={openMeeting}
              query={filter}
              details={raceCards}
              onBack={closeMeetingPanel}
              onRace={(r) => openRace(openMeeting, r)}
              onPrefetch={(r) => prefetchRace(openMeeting, r)}
            />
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
                        <div key={meetingPanelKey(m)}>
                          <MeetingCard meeting={m} onOpen={() => openMeetingPanel(m)} />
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
          cardRaces={raceCard}
          startBriefing={raceView === "briefing"}
          view={raceView}
          onViewChange={(next) => {
            const state = raceDialogHistoryState();
            if (next === "briefing") set({ briefing: "1", raceTab: "" }, { replace: true, state });
            else set({ briefing: "", raceTab: next === "form" ? "" : next }, { replace: true, state });
          }}
          briefingHorse={(params.get("horse") ?? "").trim()}
          onClose={closeRace}
          onRaceChange={(next) => {
            set({ race: String(next.race), briefing: "", raceTab: "" }, { replace: true, state: raceDialogHistoryState() });
          }}
          onStats={(t) => {
            closeRace();
            onStats(t);
          }}
          onHorse={(h) => {
            set({ race: "", raceId: "", briefing: "", raceTab: "" }, { replace: true, state: undefined });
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
            set(
              {
                meeting: "",
                meetingId: "",
                raceId: "",
                track: where.track,
                date: where.date,
                race: String(where.race),
                briefing: "",
                raceTab: "",
              },
              { replace: true, state: undefined },
            );
          }}
          extra={<AddToVirtualButton target={{ formfav: { name: horse.name, code: horse.code } }} name={horse.name} />}
        />
      )}
    </>
  );
}

function textField(raw: MeetingRace, keys: string[]): string | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as MeetingRace & Record<string, unknown>;
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function MeetingHead({
  meeting,
  onOpen,
  open = false,
}: {
  meeting: Meeting;
  onOpen?: () => void;
  open?: boolean;
}) {
  const liveTv = useLiveBroadcasts();
  const races = Array.isArray(meeting.races) ? meeting.races : [];
  const live = liveTv.forTrack(meeting.track ?? meeting.slug);
  const first = clock(races.find((r) => r.startTime)?.startTime ?? null);
  const code = CODES.find((c) => c.value === meeting.raceCode)?.label;
  const surfaces = [...new Set(races.map((race) => textField(race, ["surface", "trackSurface", "track_surface"])).filter((value): value is string => !!value))];
  const title = meeting.track ?? meeting.slug;
  return (
    <div className={`sd-ff-meeting-head${open ? " is-open" : ""}${live ? " has-live" : ""}`}>
      <div className="sd-ff-meeting-main">
        {onOpen ? (
          <button type="button" className="sd-ff-meeting-toggle" onClick={onOpen}>
            <span className="sd-ff-kicker">{regionName(meeting.country)}</span>
            <strong className="sd-title">{title}</strong>
            <span className="sd-facts">
              {races.length} {races.length === 1 ? "race" : "races"}
              {code && ` · ${code}`}
              {surfaces.length > 0 && ` · ${surfaces.join(" · ")}`}
            </span>
            {meeting.abandoned && <span className="sd-pill is-off">Abandoned</span>}
          </button>
        ) : (
          <div className="sd-ff-meeting-toggle is-static">
            <span className="sd-ff-kicker">{regionName(meeting.country)}</span>
            <strong className="sd-title">{title}</strong>
            <span className="sd-facts">
              {races.length} {races.length === 1 ? "race" : "races"}
              {code && ` · ${code}`}
              {surfaces.length > 0 && ` · ${surfaces.join(" · ")}`}
            </span>
            {meeting.abandoned && <span className="sd-pill is-off">Abandoned</span>}
          </div>
        )}
        {live ? <LiveTvPill broadcast={live} className="sd-ff-live" /> : null}
      </div>
      <div className="sd-ff-head-side">
        {first && <span className="sd-time sd-num">{first}</span>}
        {onOpen ? (
          <button type="button" className="sd-ff-chevron-btn" aria-label={`Show ${title} races`} onClick={onOpen}>
            <span className="sd-ff-chevron" aria-hidden="true">
              <Icon.Right />
            </span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

function MeetingCard({ meeting, onOpen }: { meeting: Meeting; onOpen: () => void }) {
  return (
    <div className="sd-card sd-ff-meeting gx-glass">
      <MeetingHead meeting={meeting} onOpen={onOpen} />
    </div>
  );
}

function MeetingRacePanel({
  meeting,
  query,
  details,
  onBack,
  onRace,
  onPrefetch,
}: {
  meeting: Meeting;
  query: string;
  details: Map<string, RaceDetail>;
  onBack: () => void;
  onRace: (r: MeetingRace) => void;
  onPrefetch: (r: MeetingRace) => void;
}) {
  const races = filterMeetingRaces(meeting, query, details);
  const listId = `ff-${meeting.date}-${meeting.raceCode}-${meeting.country}-${meeting.slug}`;
  return (
    <section className="sd-ff-race-panel" aria-label={`${meeting.track ?? meeting.slug} races`}>
      <button type="button" className="sd-results-back gx-glass" onClick={onBack}>
        Back
      </button>
      <div className="sd-card sd-ff-meeting gx-glass">
        <MeetingHead meeting={meeting} open />
        <ul className="sd-ff-races" id={listId}>
          {races.filter((r) => r && typeof r === "object").map((r) => (
            <RaceRow key={r.number} meeting={meeting} race={r} onRace={onRace} onPrefetch={onPrefetch} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function RaceRow({
  meeting,
  race,
  onRace,
  onPrefetch,
}: {
  meeting: Meeting;
  race: MeetingRace;
  onRace: (r: MeetingRace) => void;
  onPrefetch: (r: MeetingRace) => void;
}) {
  const surface = textField(race, ["surface", "trackSurface", "track_surface"]);
  const meta = raceRowMeta(race, { clock: clock(race.startTime), distance: usDistance(race.distance), surface });
  const raceNumber = race.number;
  return (
    <li className="sd-ff-race">
      <div className="sd-ff-race-card">
        <button
          type="button"
          className="sd-ff-race-open"
          onClick={() => onRace(race)}
          onPointerEnter={() => onPrefetch(race)}
          onFocus={() => onPrefetch(race)}
          disabled={race.number === null}
        >
          <span className="sd-ff-rno">R{race.number}</span>
          <span className="sd-ff-rmain">
            <span className="sd-ff-rname">{race.name ?? `Race ${race.number}`}</span>
            {meta ? <small className="sd-num">{meta}</small> : null}
            <RaceMoneyPills race={race} />
            {raceConditions(race) ? <small className="sd-ff-conditions">{raceConditions(race)}</small> : null}
            {wagerParts(raceWagers(race)).length ? (
              <span className="sd-ff-wagers">
                {wagerParts(raceWagers(race)).map((part) => (
                  <span key={part} className="sd-ff-wager">
                    {part}
                  </span>
                ))}
              </span>
            ) : null}
          </span>
          {race.abandoned && <span className="sd-pill is-off">Abandoned</span>}
        </button>
        <div className="sd-ff-race-actions">
          {meeting.track && raceNumber != null && raceNumber >= 1 ? (
            <AiLaunch
              row
              tool="race-briefing"
              label={`AI Briefing for Race ${raceNumber}`}
              prefill={{
                race: race.name ?? "",
                raceNumber: String(raceNumber),
                track: meeting.track,
                date: meeting.date,
                distance: race.distance ?? "",
                raceClass: race.raceClass ?? "",
                surface: surface ?? "",
                runners: race.runners != null ? String(race.runners) : "",
                source: "entries-results",
              }}
            />
          ) : null}
          <button
            type="button"
            className="sd-ff-go-btn"
            aria-label={`Open race ${race.number}`}
            onClick={() => onRace(race)}
            onPointerEnter={() => onPrefetch(race)}
            onFocus={() => onPrefetch(race)}
            disabled={race.number === null}
          >
            <span className="sd-ff-go" aria-hidden="true">
              <Icon.Right />
            </span>
          </button>
        </div>
      </div>
    </li>
  );
}

