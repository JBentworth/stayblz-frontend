import { restoreWindowScroll } from "./scrollRestore";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Empty, Icon, Skeletons } from "../community/ui";
import { isISODate, shiftDate, todayISO } from "../racing/format";
import { fmtTime } from "../../appTime";
import { ApiError } from "../../api";
import { useFeatureGate } from "../../features/flags";
import LoadNotice from "../load/LoadNotice";
import { MEETINGS_TIMEOUT_MS, useTimedLoad } from "../load/useTimedLoad";
import { formFav, type Meeting, type MeetingRace, type RaceWhere } from "./formfavApi";
import { RaceSexPill } from "./RaceMoneyPills";
import { RaceDialog } from "./formfavDialogs";
import { meetingCodes, COUNTRIES, ZONES } from "./formfavUi";
import { useAuth } from "../../auth";
import { usDistance } from "./usDistance";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";
import {
  RESULTS_DEFAULT_DAYS,
  RESULTS_LOOKBACK_DAYS,
  resultsArchive,
  type ResultRaceChart,
  type ResultTrack,
  type ResultsList,
} from "./resultsApi";
import {
  breedLabel,
  countryLabel,
  formatRaceMargin,
  horseNameWithoutMargin,
  payoutFor,
  raceFacts,
  raceHasOfficialResult,
  resultStatusLabel,
  resultsDayHeading,
  resultsDayPill,
  uniqueResultDays,
  spaceFootnoteTokens,
  topThree,
  winnerStripText,
} from "./resultsFormat";
import { hasMarginValue } from "./resultColumns";

/**
 * Stayblz Data → Results. When /api/features sends resultsArchive, the stored archive lists every
 * track for the last 7–14 days with no date picking. Otherwise Results falls back to FormFav meetings.
 */
export default function ResultsView() {
  const features = useFeatureGate();
  if (!features.ready) return <Skeletons kind="card" count={6} />;
  if (features.flags.resultsArchive) return <ArchiveResults />;
  return <FallbackResults />;
}

function ArchiveResults() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const today = todayISO();
  const oldest = shiftDate(today, -(RESULTS_LOOKBACK_DAYS - 1));
  const defaultFrom = shiftDate(today, -(RESULTS_DEFAULT_DAYS - 1));
  const inWindow = (value: string | null): value is string => isISODate(value) && value >= oldest && value <= today;
  const rawFrom = params.get("from");
  const rawTo = params.get("to");
  const custom = inWindow(rawFrom) || inWindow(rawTo);
  const queryFrom = custom && inWindow(rawFrom) ? rawFrom : defaultFrom;
  const queryTo = custom && inWindow(rawTo) && rawTo >= queryFrom ? rawTo : custom && inWindow(rawFrom) ? queryFrom : today;
  const dayFilter = params.get("day");
  const openDate = params.get("date");
  const openSlug = params.get("track");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [hits, setHits] = useState<Awaited<ReturnType<typeof resultsArchive.search>> | null>(null);
  const [searchError, setSearchError] = useState("");
  const [olderOpen, setOlderOpen] = useState(custom);
  const listScrollRef = useRef<number | null>(null);
  const wasOpenRef = useRef(false);
  const pushedTrackRef = useRef(false);

  const set = (values: Record<string, string>, options?: { replace?: boolean }) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(values)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: options?.replace ?? true });
  };

  const openTrack = (date: string, slug: string, clearDay = false) => {
    listScrollRef.current = window.scrollY;
    pushedTrackRef.current = true;
    set(clearDay ? { date, track: slug, day: "" } : { date, track: slug }, { replace: false });
  };

  const closeTrack = () => {
    if (pushedTrackRef.current) {
      pushedTrackRef.current = false;
      navigate(-1);
      return;
    }
    set({ date: "", track: "" }, { replace: true });
  };

  const isTrackOpen = Boolean(openDate && openSlug);
  useEffect(() => {
    if (isTrackOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      window.scrollTo(0, 0);
      return;
    }
    if (!isTrackOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      pushedTrackRef.current = false;
      const saved = listScrollRef.current;
      if (saved != null) {
        listScrollRef.current = null;
        return restoreWindowScroll(saved);
      }
    }
  }, [isTrackOpen]);

  const list = useTimedLoad(
    `results:${queryFrom}|${queryTo}`,
    async (signal) => {
      try {
        return await resultsArchive.list({ from: queryFrom, to: queryTo }, signal);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return { from: queryFrom, to: queryTo, days: [], fallback: true as const };
        throw error;
      }
    },
    [queryFrom, queryTo],
    MEETINGS_TIMEOUT_MS,
  );

  useEffect(() => {
    const needle = query.trim();
    if (needle.length < 2) {
      setHits(null);
      setSearchError("");
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(() => {
      resultsArchive
        .search(needle, controller.signal)
        .then((body) => {
          setHits(body);
          setSearchError("");
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          setHits(null);
          setSearchError(error instanceof Error ? error.message : "Search couldn't be loaded.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 180);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const fallback = Boolean(list.data && "fallback" in list.data && list.data.fallback);
  const days = useMemo(() => {
    return uniqueResultDays(list.data?.days ?? [])
      .map((day) => ({
        ...day,
        tracks: day.tracks
          .map((track) => ({ ...track, raceCount: track.races.filter(raceHasOfficialResult).length }))
          .filter((track) => track.raceCount > 0 || (track.winners ?? []).length > 0),
      }))
      .filter((day) => day.tracks.length > 0)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [list.data]);
  const latestDay = days[0]?.date ?? "";
  const shownDays = useMemo(() => {
    if (dayFilter === "all") return days;
    if (dayFilter && isISODate(dayFilter)) return days.filter((day) => day.date === dayFilter);
    if (latestDay) return days.filter((day) => day.date === latestDay);
    return days;
  }, [days, dayFilter, latestDay]);

  if (fallback) return <FallbackResults />;

  const listedTrack =
    openDate && openSlug
      ? days.flatMap((day) => day.tracks.map((track) => ({ date: day.date, track }))).find((row) => row.date === openDate && row.track.slug === openSlug)
      : null;

  if (openDate && openSlug) {
    return (
      <TrackDrillDown
        date={openDate}
        slug={openSlug}
        preview={listedTrack?.track ?? null}
        raceNumber={Number(params.get("race")) || 0}
        onBack={closeTrack}
      />
    );
  }

  return (
    <div className="sd-results">
      <div className="sd-results-toolbar gx-glass">
        <div className="sd-ff-pills" role="list" aria-label="Result days">
          <button
            type="button"
            className={`sd-ff-pill${dayFilter === "all" ? " is-on" : ""}`}
            aria-pressed={dayFilter === "all"}
            onClick={() => set({ day: "all" })}
          >
            All days
          </button>
          {days.map((day) => (
            <button
              key={day.date}
              type="button"
              className={`sd-ff-pill${(dayFilter === day.date || (!dayFilter && day.date === latestDay)) ? " is-on" : ""}`}
              aria-pressed={dayFilter === day.date || (!dayFilter && day.date === latestDay)}
              onClick={() => set({ day: day.date })}
            >
              {resultsDayPill(day.date, today)}
            </button>
          ))}
        </div>
        <label className="cm-search sd-results-search">
          <Icon.Search />
          <input
            type="search"
            value={query}
            maxLength={60}
            placeholder="Search horse, jockey, trainer, or track"
            aria-label="Search results"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="sd-results-older">
          <button type="button" className="sd-ff-reset gx-glass" aria-expanded={olderOpen} onClick={() => setOlderOpen((open) => !open)}>
            Older dates
          </button>
          {custom && (
            <button type="button" className="sd-ff-reset gx-glass" onClick={() => set({ from: "", to: "", day: "" })}>
              Last 7 days
            </button>
          )}
        </div>
        {olderOpen ? (
          <div className="sd-results-range">
            <label className="cm-select">
              <span>From</span>
              <input
                type="date"
                value={queryFrom}
                min={oldest}
                max={queryTo}
                onChange={(e) => {
                  const value = e.target.value;
                  if (!inWindow(value)) return;
                  set({ from: value, to: queryTo < value ? value : queryTo, day: "" });
                }}
              />
            </label>
            <label className="cm-select">
              <span>To</span>
              <input
                type="date"
                value={queryTo}
                min={queryFrom}
                max={today}
                onChange={(e) => {
                  const value = e.target.value;
                  if (!inWindow(value)) return;
                  set({ from: queryFrom > value ? value : queryFrom, to: value, day: "" });
                }}
              />
            </label>
          </div>
        ) : null}
      </div>

      {query.trim().length >= 2 ? (
        <SearchHits
          searching={searching}
          error={searchError}
          hits={hits}
          onOpen={(date, slug) => {
          setQuery("");
          openTrack(date, slug, true);
        }}
        />
      ) : (
        <>
          <LoadNotice
            loading={list.loading && !list.data}
            error={list.error}
            hasData={!!list.data}
            loadingText="Loading results…"
            onRetry={list.retry}
          />
          {!list.data ? null : shownDays.length === 0 ? (
            <Empty title="No results on these days">
              <p>Nothing is stored from {queryFrom} through {queryTo}. Try another range, or check back after the races are official.</p>
            </Empty>
          ) : (
            <ResultsDays days={shownDays} today={today} onOpen={(date, slug) => openTrack(date, slug)} />
          )}
        </>
      )}
    </div>
  );
}

function SearchHits({
  searching,
  error,
  hits,
  onOpen,
}: {
  searching: boolean;
  error: string;
  hits: { query: string; results: { date: string; track: string; slug: string; raceNumber: number; match: string; horse: string | null; jockey: string | null; trainer: string | null }[] } | null;
  onOpen: (date: string, slug: string) => void;
}) {
  if (searching && !hits) return <p className="sd-muted" role="status">Searching results…</p>;
  if (error) return <p className="cm-error" role="alert">{error}</p>;
  if (!hits) return null;
  if (!hits.results.length) {
    return (
      <Empty title="No matches">
        <p>No stored result matches “{hits.query}”. Try a horse, jockey, trainer, or track.</p>
      </Empty>
    );
  }
  return (
    <section className="sd-list" aria-label="Results search">
      <p className="sd-count" role="status">
        {hits.results.length} {hits.results.length === 1 ? "match" : "matches"}
      </p>
      <ul className="sd-results-hits">
        {hits.results.map((hit) => (
          <li key={`${hit.date}-${hit.slug}-${hit.raceNumber}-${hit.match}-${hit.horse ?? ""}`}>
            <button type="button" className="sd-results-hit gx-glass" onClick={() => onOpen(hit.date, hit.slug)}>
              <strong>
                {hit.track} · R{hit.raceNumber}
              </strong>
              <span>
                {hit.date} · {hit.match}
                {hit.horse ? ` · ${hit.horse}` : ""}
                {hit.jockey ? ` · ${hit.jockey}` : ""}
                {hit.trainer ? ` · ${hit.trainer}` : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ResultsDays({
  days,
  today,
  onOpen,
}: {
  days: ResultsList["days"];
  today: string;
  onOpen: (date: string, slug: string) => void;
}) {
  const tracks = days.reduce((n, day) => n + day.tracks.length, 0);
  return (
    <section className="sd-list sd-ff-by-date" aria-label="Results by date">
      <p className="sd-count" role="status">
        {tracks} {tracks === 1 ? "track" : "tracks"}
      </p>
      {days.map((day) => {
        const id = `results-day-${day.date}`;
        return (
          <section key={day.date} className="sd-ff-day" aria-labelledby={id}>
            <h2 className="sd-ff-day-head" id={id}>
              <span>{resultsDayHeading(day.date, today)}</span>
              <span className="sd-ff-day-count">
                {day.tracks.length} {day.tracks.length === 1 ? "track" : "tracks"}
              </span>
            </h2>
            <div className="sd-results-grid">
              {day.tracks.map((track) => (
                <TrackCard key={`${day.date}-${track.slug}`} track={track} onOpen={() => onOpen(day.date, track.slug)} />
              ))}
            </div>
          </section>
        );
      })}
    </section>
  );
}

function TrackCard({ track, onOpen }: { track: ResultTrack; onOpen: () => void }) {
  const breed = breedLabel(track.breed, track.raceCode);
  const country = countryLabel(track.country);
  const strip = winnerStripText(track.winners);
  return (
    <button type="button" className="sd-results-card gx-glass" onClick={onOpen}>
      <span className="sd-results-card-top">
        <strong className="sd-title">{track.track}</strong>
        <span className="sd-results-badges">
          {breed ? <span className="sd-results-badge">{breed}</span> : null}
          {country ? <span className="sd-results-badge">{country}</span> : null}
        </span>
      </span>
      <span className="sd-facts">
        {track.raceCount} {track.raceCount === 1 ? "race" : "races"}
      </span>
      {strip ? <span className="sd-results-strip">{strip}</span> : <span className="sd-muted">Winners post as each race is official.</span>}
    </button>
  );
}

function TrackDrillDown({
  date,
  slug,
  preview,
  raceNumber,
  onBack,
}: {
  date: string;
  slug: string;
  preview: ResultTrack | null;
  raceNumber: number;
  onBack: () => void;
}) {
  const today = todayISO();
  const detail = useTimedLoad(
    `results-track:${date}|${slug}`,
    (signal) => resultsArchive.track(date, slug, signal),
    [date, slug],
    MEETINGS_TIMEOUT_MS,
  );
  const track = detail.data ?? preview;
  return (
    <div className="sd-results-drill">
      <button type="button" className="sd-results-back gx-glass" onClick={onBack}>
        Back to results
      </button>
      <LoadNotice
        loading={detail.loading && !track}
        error={detail.error}
        hasData={!!track}
        loadingText="Loading race charts…"
        onRetry={detail.retry}
      />
      {!track ? null : (
        <>
          <header className="sd-results-drill-head">
            <p className="sd-ff-kicker">{resultsDayHeading(date, today)}</p>
            <h2>{track.track}</h2>
            <p className="sd-facts">
              {[breedLabel(track.breed, track.raceCode), countryLabel(track.country), `${track.raceCount} ${track.raceCount === 1 ? "race" : "races"}`]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </header>
          <div className="sd-results-races">
            {raceNumber > 0 && !track.races.some((race) => race.raceNumber === raceNumber && raceHasOfficialResult(race)) ? (
              <NotRunYet date={date} slug={slug} raceNumber={raceNumber} startTime={track.races.find((race) => race.raceNumber === raceNumber)?.startTime} />
            ) : null}
            {track.races.filter(raceHasOfficialResult).map((race) => (
              <RaceChart key={race.raceNumber} race={race} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function postTimeMt(iso?: string | null) {
  if (!iso) return "";
  const time = fmtTime(iso);
  return time ? `${time} MT` : "";
}

function NotRunYet({ date, slug, raceNumber, startTime }: { date: string; slug: string; raceNumber: number; startTime?: string | null }) {
  const post = postTimeMt(startTime);
  const entry = `/stayblz-data/entries?date=${encodeURIComponent(date)}&track=${encodeURIComponent(slug)}&race=${raceNumber}`;
  return (
    <article className="sd-results-race gx-glass" role="status">
      <header className="sd-results-race-head">
        <span className="sd-ff-rno">R{raceNumber}</span>
        <div>
          <strong>Race {raceNumber}</strong>
          <p className="sd-facts">{post ? `Not run yet, post time ${post}` : "Not run yet"}</p>
        </div>
      </header>
      <p>
        <Link to={entry}>Open this race's entry</Link>
      </p>
    </article>
  );
}

function RaceChart({ race }: { race: ResultRaceChart }) {
  const podium = topThree(race);
  const order = race.finishingOrder ?? [];
  const splits = race.fractionalSplits ?? [];
  const scratches = race.scratches ?? [];
  const exotics = race.exoticPayouts ?? [];
  return (
    <article className="sd-results-race gx-glass">
      <header className="sd-results-race-head">
        <span className="sd-ff-rno">R{race.raceNumber}</span>
        <div>
          <strong>{race.raceClass ?? `Race ${race.raceNumber}`}</strong>
          <p className="sd-facts">{raceFacts(race) || "Chart details pending"}</p>
          <p className="sd-muted">{resultStatusLabel(race.status)}</p>
        </div>
      </header>
      {podium.length ? (
        <ol className="sd-results-podium">
          {podium.map((row) => {
            const pay = payoutFor(race, row.name);
            return (
              <li key={`${row.finish}-${row.name}`}>
                <span className="sd-results-fin">{row.finish}</span>
                <span>
                  <strong>{horseNameWithoutMargin(row.name, row.margin)}</strong>
                  <HorsePedigreeLine horse={row} />
                  <small>
                    {[pay?.win && `Win ${pay.win}`, pay?.place && `Place ${pay.place}`, pay?.show && `Show ${pay.show}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
      {(race.finalTime || splits.length > 0) && (
        <p className="sd-results-times sd-num">
          {splits.length ? `Fractions ${splits.join(" · ")}` : null}
          {splits.length && race.finalTime ? " · " : null}
          {race.finalTime ? `Final ${race.finalTime}` : null}
        </p>
      )}
      {exotics.length ? (
        <div className="sd-table-wrap">
          <table className="sd-table sd-results-exotics">
            <caption>Exotic payouts</caption>
            <thead>
              <tr>
                <th>Bet</th>
                <th>Combo</th>
                <th>Payout</th>
              </tr>
            </thead>
            <tbody>
              {exotics.map((row, i) => (
                <tr key={`${row.betType}-${row.combo}-${i}`}>
                  <td>
                    {row.betType}
                    {row.base ? <small> {row.base}</small> : null}
                  </td>
                  <td>{row.combo ?? "—"}</td>
                  <td className="sd-num">{row.payout ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {scratches.length ? <p className="sd-results-scratches">Scratched: {scratches.join(", ")}</p> : null}
      {order.length ? (
        <>
          <ol className="sd-results-order-list">
            {order.map((row) => (
              <li key={`${row.finish}-${row.name}`}>
                <span className="sd-results-fin">{row.finish ?? "—"}</span>
                <span>
                  <strong>{horseNameWithoutMargin(row.name, row.margin)}</strong>
                  <HorsePedigreeLine horse={row} />
                  <small>
                    {[formatRaceMargin(row.margin), row.odds, row.jockey, row.trainer].filter(Boolean).join(" · ")}
                  </small>
                </span>
              </li>
            ))}
          </ol>
          <div className="sd-table-wrap sd-results-order-table">
            {(() => {
              const showMargin = order.some((row) => hasMarginValue(row.margin));
              const showOdds = order.some((row) => Boolean(row.odds && !/^[-\u2012\u2013\u2014\u2015]+$/.test(row.odds.trim())));
              return (
                <table className="sd-table sd-results-order">
                  <caption>Finishing order</caption>
                  <thead>
                    <tr>
                      <th>Fin</th>
                      <th>Horse</th>
                      {showMargin ? <th>Margin</th> : null}
                      {showOdds ? <th>Odds</th> : null}
                      <th>Jockey</th>
                      <th>Trainer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.map((row) => (
                      <tr key={`${row.finish}-${row.name}`}>
                        <td className="sd-num">{row.finish ?? "—"}</td>
                        <td>
                          <strong>{horseNameWithoutMargin(row.name, row.margin)}</strong>
                          <HorsePedigreeLine horse={row} />
                          {row.owner ? <small> {row.owner}</small> : null}
                        </td>
                        {showMargin ? <td>{formatRaceMargin(row.margin) || "—"}</td> : null}
                        {showOdds ? <td className="sd-num">{row.odds && !/^[-\u2012\u2013\u2014\u2015]+$/.test(row.odds.trim()) ? row.odds : "—"}</td> : null}
                        <td>{row.jockey ?? "—"}</td>
                        <td>{row.trainer ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              );
            })()}
          </div>
        </>
      ) : null}
      {race.tripNote ? <p className="sd-results-trip">{spaceFootnoteTokens(race.tripNote)}</p> : null}
    </article>
  );
}

function FallbackResults() {
  const { user } = useAuth();
  const visibleCodes = meetingCodes(user?.profile?.country);
  const today = todayISO();
  const from = shiftDate(today, -(RESULTS_DEFAULT_DAYS - 1));
  const [race, setRace] = useState<RaceWhere | null>(null);
  // SB-089: race numbers on the card the open race came from, for prev/next inside the race dialog.
  const [raceCard, setRaceCard] = useState<number[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const meetings = useTimedLoad(
    `results-fallback:${from}|${today}`,
    (signal) =>
      formFav.meetings(
        {
          from,
          to: today,
          codes: visibleCodes.map((c) => c.value),
          zones: ZONES.map((z) => z.value),
          countries: COUNTRIES.map((c) => c.value),
        },
        signal,
      ),
    [from, today],
    MEETINGS_TIMEOUT_MS,
  );
  const groups = useMemo(() => {
    const map = new Map<string, Meeting[]>();
    for (const meeting of meetings.data?.meetings ?? []) {
      if (meeting.date > today) continue;
      const rows = map.get(meeting.date);
      if (rows) rows.push(meeting);
      else map.set(meeting.date, [meeting]);
    }
    return [...map.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([date, items]) => ({ date, items }));
  }, [meetings.data, today]);

  const openRace = (meeting: Meeting, r: MeetingRace) => {
    if (!meeting.slug || r.number === null) return;
    const where = {
      date: meeting.date,
      code: meeting.raceCode,
      tz: meeting.timezone,
      track: meeting.slug,
      race: r.number,
      country: meeting.country ?? "us",
    };
    formFav.prefetchRace(where);
    setRaceCard(meeting.races.map((item) => item.number).filter((n): n is number => n !== null));
    setRace(where);
  };

  return (
    <div className="sd-results">
      <p className="sd-muted" role="status">
        Showing the latest race days from Stayblz Racing Data. Full stored charts appear when the results archive is on.
      </p>
      <LoadNotice
        loading={meetings.loading && !meetings.data}
        error={meetings.error}
        hasData={!!meetings.data}
        loadingText="Loading results…"
        onRetry={meetings.retry}
      />
      {!meetings.data ? null : groups.length === 0 ? (
        <Empty title="No results listed yet">
          <p>Nothing is listed from {from} through {today}. Check back after the races are official.</p>
        </Empty>
      ) : (
        <section className="sd-list sd-ff-by-date" aria-label="Results by date">
          {groups.map((group) => {
            const id = `fallback-day-${group.date}`;
            return (
              <section key={group.date} className="sd-ff-day" aria-labelledby={id}>
                <h2 className="sd-ff-day-head" id={id}>
                  <span>{resultsDayHeading(group.date, today)}</span>
                  <span className="sd-ff-day-count">
                    {group.items.length} {group.items.length === 1 ? "track" : "tracks"}
                  </span>
                </h2>
                <div className="sd-results-grid">
                  {group.items.map((meeting) => {
                    const key = `${meeting.date}-${meeting.slug}-${meeting.raceCode}`;
                    const expanded = open === key;
                    return (
                      <div key={key} className="sd-results-fallback gx-glass">
                        <button type="button" className="sd-results-card" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : key)}>
                          <span className="sd-results-card-top">
                            <strong className="sd-title">{meeting.track ?? meeting.slug}</strong>
                            <span className="sd-results-badges">
                              {breedLabel(null, meeting.raceCode) ? <span className="sd-results-badge">{breedLabel(null, meeting.raceCode)}</span> : null}
                              {countryLabel(meeting.country) ? <span className="sd-results-badge">{countryLabel(meeting.country)}</span> : null}
                            </span>
                          </span>
                          <span className="sd-facts">
                            {meeting.races.length} {meeting.races.length === 1 ? "race" : "races"}
                          </span>
                        </button>
                        {expanded ? (
                          <ul className="sd-ff-races">
                            {meeting.races.map((r) => (
                              <li key={r.number} className="sd-ff-race">
                                <button
                                  type="button"
                                  className="sd-ff-race-open"
                                  onClick={() => openRace(meeting, r)}
                                  onPointerEnter={() => {
                                    if (!meeting.slug || r.number === null) return;
                                    formFav.prefetchRace({
                                      date: meeting.date,
                                      code: meeting.raceCode,
                                      tz: meeting.timezone,
                                      track: meeting.slug,
                                      race: r.number,
                                      country: meeting.country ?? "us",
                                    });
                                  }}
                                  disabled={r.number === null}
                                >
                                  <span className="sd-ff-rno">R{r.number}</span>
                                  <span className="sd-ff-rmain">
                                    <span className="sd-ff-rname">{r.name ?? `Race ${r.number}`}</span>
                                    <small>{usDistance(r.distance)}</small>
                                    <RaceSexPill race={r} />
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </section>
      )}
      {race ? <RaceDialog where={race} cardRaces={raceCard} onClose={() => setRace(null)} onStats={() => setRace(null)} /> : null}
    </div>
  );
}
