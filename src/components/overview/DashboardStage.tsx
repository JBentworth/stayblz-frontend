import { lazy, Suspense, type ReactNode } from "react";
import { Link } from "react-router-dom";
import StayblzAiIcon from "../../ai/StayblzAiIcon";
import { RaceMoneyPills } from "../stayblz-data/RaceMoneyPills";
import { raceMoneyView } from "../stayblz-data/raceMoney";
import { usDistance } from "../stayblz-data/usDistance";
import type { OverviewRace } from "../stayblz-data/formfavApi";
import { clock } from "../stayblz-data/formfavUi";
import { dateLabel } from "../racing/format";
import { useFeatures } from "../../features/flags";
import { horseNameMissing, shiftIso, useRaceWatch, type WatchHorse } from "./raceWatch";
import { StayblzLoading } from "../StartupLoader";
import { personasFor, personaLabel, overviewLead } from "./dashboardProfile";
const ClaimStandouts = lazy(() => import("./ClaimStandouts"));
const WorkoutPeek = lazy(() => import("./WorkoutPeek"));
import type { User } from "../../types";
import { zoneDateInput } from "../../appTime";
import LiveTvPill from "../tv/LiveTvPill";
import HorsePedigreeLine from "../../horses/HorsePedigreeLine";
import { useLiveBroadcasts } from "../../tv/useLiveBroadcasts";
import type { LiveBroadcast } from "../../tv/liveBroadcasts";

const shortDay = (iso: string) => dateLabel(iso, "short").replace(/,? \d{4}$/, "");
const when = (race: OverviewRace) => [shortDay(race.date), clock(race.startTime)].filter(Boolean).join(" · ");

function raceKey(race: OverviewRace) {
  return `${race.code}${race.date}${race.slug}${race.raceNumber}`;
}

function entered(horses: WatchHorse[]) {
  return horses.filter((horse) => horse.race?.nextEntry).slice(0, 3);
}

/** Read a real API string; empty and missing values stay empty. */
function entryText(row: Record<string, unknown> | null | undefined, keys: string[]) {
  if (!row) return "";
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function entryNumber(row: Record<string, unknown> | null | undefined, keys: string[]) {
  if (!row) return null;
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && /^\d+$/.test(value.trim())) return Number(value.trim());
  }
  return null;
}

/** Today / Tomorrow in Utah, otherwise the same short weekday date as the Overview race cards. */
function entryDay(iso: string) {
  const day = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const today = zoneDateInput();
  if (day === today) return "Today";
  if (day === shiftIso(today, 1)) return "Tomorrow";
  return shortDay(day);
}

type NextEntry = NonNullable<NonNullable<WatchHorse["race"]>["nextEntry"]>;

function entryMeta(next: NextEntry | null) {
  const row = next && typeof next === "object" ? (next as Record<string, unknown>) : null;
  const date = entryText(row, ["date", "raceDate", "race_date"]);
  const start = entryText(row, ["startTime", "start_time"]);
  const track = entryText(row, ["track"]);
  const raceNumber = typeof next?.raceNumber === "number" ? next.raceNumber : entryNumber(row, ["raceNumber", "race_number"]);
  const day = date ? entryDay(date) : "";
  // A date-only value is not a post time.
  const time = start && !/^\d{4}-\d{2}-\d{2}$/.test(start) ? clock(start) : null;
  return {
    date: date.slice(0, 10),
    startTime: start || null,
    raceNumber,
    day,
    time,
    soon: day === "Today" || day === "Tomorrow",
    line: [track, raceNumber != null ? `Race ${raceNumber}` : ""].filter(Boolean),
  };
}

export default function DashboardStage({
  user,
  featured,
  upcoming,
  stakes,
  loading,
  aiLive,
  version,
  onRace,
}: {
  user: User | null;
  featured: OverviewRace | undefined;
  upcoming: OverviewRace[];
  stakes: OverviewRace[];
  loading: boolean;
  aiLive: boolean;
  version: number;
  onRace: (race: OverviewRace) => void;
}) {
  const flags = useFeatures();
  const personas = personasFor(user);
  const primary = personas[0] ?? "new";
  const watch = useRaceWatch(version);
  const liveTv = useLiveBroadcasts();
  const featuredLive = featured ? liveTv.forTrack(featured.track) : null;
  const polish = flags.uxPolish1222;
  const entries = entered(watch.data?.horses ?? []).filter((horse) => !polish || !horseNameMissing(horse.name));
  const nextRaces = upcoming.filter((race) => raceKey(race) !== (featured ? raceKey(featured) : "")).slice(0, 3);
  const nextStakes = stakes.filter((race) => raceKey(race) !== (featured ? raceKey(featured) : "")).slice(0, 3);
  const claiming = upcoming.filter((race) => !!raceMoneyView(race).claim).slice(0, 3);
  const showEntries = personas.includes("owner") || personas.includes("trainer");
  const showWorkouts = personas.includes("trainer") || primary === "trainer";
  const showBreeding = personas.includes("breeder");
  const showClaim = personas.includes("bloodstock") || primary === "fan" || primary === "new" || primary === "admin" || personas.includes("bloodstock");
  const showStakes = personas.includes("breeder") || personas.includes("owner") || primary === "new" || primary === "fan";

  return (
    <section className="gd-stage gx-glass" aria-labelledby="gd-stage-title">
      <header className="gd-stage-head">
        <div>
          <p className="gd-kicker">
            <span className="gd-pulse" aria-hidden="true" /> {personaLabel(user, polish)}
          </p>
          <h1 id="gd-stage-title">
            Overview<span>.</span>
          </h1>
          <p className="gd-stage-lead">{overviewLead(user)}</p>
        </div>
        {featured && featured.raceNumber !== null ? (
          <button type="button" className="gd-btn gd-btn-primary" onClick={() => onRace(featured)}>
            Open race card
          </button>
        ) : (
          <Link className="gd-btn gd-btn-primary" to="/stayblz-data">
            See meetings
          </Link>
        )}
      </header>

      <div className="gd-stage-grid">
        <article className="gd-spot">
          <div className="gd-spot-kicker-row">
            <p className="gd-kicker">{featured?.stakes ? "Next stakes race" : "Next race"}</p>
            {featuredLive ? <LiveTvPill broadcast={featuredLive} /> : null}
          </div>
          <h2>{featured?.raceName ?? (featured ? `Race ${featured.raceNumber}` : "Today's race cards")}</h2>
          {featured ? (
            <>
              <p className="gd-spot-meta">
                {[featured.track, when(featured), usDistance(featured.distance), featured.runners ? `${featured.runners} runners` : ""]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <RaceMoneyPills race={featured} prominent />
            </>
          ) : (
            <p className="gd-spot-meta">{loading ? "Loading race data…" : "No upcoming race is listed yet. Open Entries & Results for every meeting."}</p>
          )}
          {nextRaces.length ? (
            <ol className="gd-spot-races">
              {nextRaces.map((race) => (
                <RaceLiveRow key={raceKey(race)} live={liveTv.forTrack(race.track)}>
                  <button type="button" onClick={() => onRace(race)} disabled={race.raceNumber === null}>
                    <strong>{race.raceName ?? `Race ${race.raceNumber ?? ""}`}</strong>
                    <span>{[race.track, when(race)].filter(Boolean).join(" · ")}</span>
                  </button>
                </RaceLiveRow>
              ))}
            </ol>
          ) : null}
        </article>

        {showEntries ? (
          <article className="gd-spot-card">
            <p className="gd-kicker">Your entries</p>
            {entries.length ? (
              <ul className="gd-focus-list">
                {entries.map((horse) => {
                  const next = horse.race?.nextEntry ?? null;
                  const meta = entryMeta(next);
                  return (
                    <RaceLiveRow key={horse.key} live={liveTv.forTrack(meta.line[0] || next?.track)}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!next || meta.raceNumber == null || !meta.date) return;
                          onRace({
                            date: meta.date,
                            code: next.code,
                            timezone: next.timezone,
                            track: next.track,
                            slug: next.slug,
                            country: next.country,
                            raceNumber: meta.raceNumber,
                            raceName: horse.name,
                            raceClass: null,
                            distance: null,
                            startTime: meta.startTime,
                            runners: 0,
                            stakes: false,
                          });
                        }}
                      >
                        <strong>{horse.name}</strong>
                        <HorsePedigreeLine horse={horse} />
                        <small className="gd-entry-when">
                          {meta.line.join(" · ")}
                          {meta.day ? (
                            <>
                              {meta.line.length ? " · " : ""}
                              <span className={meta.soon ? "gd-entry-day is-soon" : "gd-entry-day"}>{meta.day}</span>
                            </>
                          ) : null}
                          {meta.time ? ` · ${meta.time}` : ""}
                        </small>
                      </button>
                    </RaceLiveRow>
                  );
                })}
              </ul>
            ) : (
              polish && watch.loading ? <StayblzLoading label="Checking entries…" /> : <p className="gd-spot-empty">{watch.loading ? "Checking entries…" : featured || upcoming.length ? "No horses are entered yet. Today's race cards are still live below." : "No horses are entered yet."}</p>
            )}
          </article>
        ) : null}

        {showStakes ? (
          <article className="gd-spot-card">
            <p className="gd-kicker">Stakes ahead</p>
            {nextStakes.length ? (
              <ul className="gd-focus-list">
                {nextStakes.map((race) => (
                  <RaceLiveRow key={raceKey(race)} live={liveTv.forTrack(race.track)}>
                    <button type="button" onClick={() => onRace(race)} disabled={race.raceNumber === null}>
                      <strong>{race.raceName ?? `Race ${race.raceNumber ?? ""}`}</strong>
                      <small>{[race.track, when(race)].filter(Boolean).join(" · ")}</small>
                    </button>
                  </RaceLiveRow>
                ))}
              </ul>
            ) : (
              <p className="gd-spot-empty">{featured?.stakes ? "The next stakes race is the featured card on this page." : "No other stakes races are listed in the next two days."}</p>
            )}
            {flags.nominationsCalendar ? (
              <Link className="gd-spot-more" to="/nominations?tab=shop">
                Nominations shop
              </Link>
            ) : null}
          </article>
        ) : null}

        {showClaim ? (
          <article className="gd-spot-card">
            <p className="gd-kicker">
              Claim Game <span className="gd-pill">PRO</span>
            </p>
            {claiming.length ? (
              <ul className="gd-focus-list">
                {claiming.map((race) => (
                  <li key={raceKey(race)}>
                    <button type="button" onClick={() => onRace(race)} disabled={race.raceNumber === null}>
                      <strong>{race.raceName ?? `Race ${race.raceNumber ?? ""}`}</strong>
                      <small>{[race.track, raceMoneyView(race).claim ? `Claim ${raceMoneyView(race).claim}` : "", when(race)].filter(Boolean).join(" · ")}</small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Suspense fallback={<p className="gd-spot-empty">Loading Claim Game…</p>}>
                <ClaimStandouts />
              </Suspense>
            )}
            <Link className="gd-spot-more" to="/claim-game">
              Open Claim Game
            </Link>
          </article>
        ) : null}

        {showWorkouts ? (
          <article className="gd-spot-card">
            <p className="gd-kicker">Workouts</p>
            <Suspense fallback={<p className="gd-spot-empty">Loading workouts…</p>}>
              <WorkoutPeek />
            </Suspense>
          </article>
        ) : null}

        {showBreeding ? (
          <article className="gd-spot-card">
            <p className="gd-kicker">Breeding</p>
            <p className="gd-spot-empty">Stallion pages and mare records stay on their own screens.</p>
            <Link className="gd-spot-more" to="/stallions">
              Open stallions
            </Link>
          </article>
        ) : null}

        {aiLive ? (
          <Link className="gd-spot-card gd-spot-ai" to="/ai">
            <StayblzAiIcon size={32} />
            <span>
              <strong>Race briefing</strong>
              <small>Stayblz AI <span className="gd-pill">AI</span></small>
            </span>
          </Link>
        ) : null}
      </div>
    </section>
  );
}

function RaceLiveRow({ live, children }: { live: LiveBroadcast | null; children: ReactNode }) {
  return (
    <li className={live ? "gd-race-live" : undefined}>
      {children}
      {live ? <LiveTvPill broadcast={live} /> : null}
    </li>
  );
}