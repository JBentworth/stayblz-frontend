import { lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import useRacingOverview, { type RacingRecord } from "../components/landing/useRacingOverview";
import { RecordDialog } from "../components/overview/RacingSections";
import MyRacingPanel from "../components/overview/MyRacingPanel";
import YourHorsesPanel from "../components/overview/YourHorsesPanel";
import { useFormFavOverview, useRaceWatch } from "../components/overview/raceWatch";
import type { DashOpen } from "../components/overview/DashboardDialogs";
import type { OverviewRace, OverviewResult, RaceWhere } from "../components/stayblz-data/formfavApi";
import { clock, pct, regionName, savedRacingNote } from "../components/stayblz-data/formfavUi";
import { RaceMoneyPills } from "../components/stayblz-data/RaceMoneyPills";
import "../components/stayblz-data/stayblz-data.css";
import { dateLabel } from "../components/racing/format";
import { GettingStarted, InviteShareCard, SinceLastVisit } from "../components/overview/GrowthCards";
import TrackMenu from "../components/overview/TrackMenu";
import { personasFor, sectionOrder, SECTION_JUMP } from "../components/overview/dashboardProfile";
import RolePulse from "../components/overview/RolePulse";
import ClaimStandouts from "../components/overview/ClaimStandouts";
import WorkoutPeek from "../components/overview/WorkoutPeek";
import BreedingPeek from "../components/overview/BreedingPeek";
import StayblzAiIcon from "../ai/StayblzAiIcon";
import { useAiOptional } from "../ai/context";
import DashboardStage from "../components/overview/DashboardStage";
import { useFeatures } from "../features/flags";
import { useAuth } from "../auth";
import { usDistance } from "../components/stayblz-data/usDistance";
import UpcomingCard from "../nominations/UpcomingCard";
import LoadNotice from "../components/load/LoadNotice";
import "../components/overview/overview.css";
import "../components/overview/overview-glass.css";
import "../components/overview/growth.css";
import "../components/overview/dashboard-clean.css";
import { RACE_HORSES_PATH } from "../components/virtual/api";
import { fmtTime, zoneDateInput } from "../appTime";

const DashboardDialogs = lazy(() => import("../components/overview/DashboardDialogs"));
const codeName = (c: string) => (c === "harness" ? "Harness" : "Thoroughbred");

function stakesLabel(value: string | null | undefined): string | null {
  const text = (value ?? "").trim();
  if (!text) return null;
  if (/^s\.?\s*stakes$/i.test(text) || /^stakes$/i.test(text)) return "Stakes";
  return text.replace(/\bS\.\s*Stakes\b/gi, "Stakes");
}

const Arrow = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 17 17 7M8 7h9v9" />
  </svg>
);
const RefreshIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5" />
  </svg>
);

/** A glass card with a numbered heading and a "See all" link. */
function Section({
  id,
  number,
  title,
  subtitle,
  link,
  children,
}: {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  link?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="gd-section gx-glass" aria-labelledby={`${id}-title`}>
      <header className="gd-section-head">
        <span className="gd-num" aria-hidden="true">{number}</span>
        <div className="gd-section-title">
          <h2 id={`${id}-title`}>{title}</h2>
          <p>{subtitle}</p>
        </div>
        {link && (
          <Link className="gd-see-all" to={link} aria-label={`See all: ${title}`}>
            <span>See all</span> <Arrow />
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}


type DeskView = "upcoming" | "results";
type LeaderView = "horses" | "jockeys" | "trainers";
const DESK_LABELS: Record<DeskView, string> = { upcoming: "Upcoming", results: "Results" };
const LEADER_LABELS: Record<LeaderView, string> = { horses: "Horses", jockeys: "Jockeys", trainers: "Trainers" };

const whereOfRace = (r: OverviewRace): RaceWhere | null =>
  r.raceNumber === null ? null : { date: r.date, code: r.code, tz: r.timezone, track: r.slug, race: r.raceNumber, country: r.country };
const shortDay = (iso: string) => dateLabel(iso, "short").replace(/,? \d{4}$/, "");
const when = (r: OverviewRace) => [shortDay(r.date), clock(r.startTime)].filter(Boolean).join(" · ");
const placeName = (r: OverviewResult, n: number) => r.placings.find((p) => p.position === n);
/** Entries & results show this many rows; "See all" opens Stayblz Data's meetings for the matching days. */
const DESK_LIMIT = 10;
const CLEAN_LIMIT = 3;
const shiftDay = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Today in Utah, YYYY-MM-DD. */
const localToday = () => zoneDateInput();

export default function Dashboard() {
  const { user } = useAuth();
  const flags = useFeatures();
  const clean = flags.dashboardCleanup;
  const deskLimit = clean ? CLEAN_LIMIT : DESK_LIMIT;
  const ai = useAiOptional();
  const personas = useMemo(() => personasFor(user), [user]);
  const order = useMemo(() => sectionOrder(user), [user]);
  const visible = order.filter((id) => {
    if (id === "nominations") return flags.nominationsCalendar;
    if (id === "ai-tools") return !clean && ai?.live === true;
    if (id === "breeding") return !clean || personas.includes("breeder");
    if (id === "stakes") return !clean;
    return true;
  });
  const [version, setVersion] = useState(0);
  const [track, setTrack] = useState("");
  const race = useFormFavOverview(track, version);
  const watch = useRaceWatch(version);
  const { data: notesData, error: notesError, refreshing: notesRefreshing, refresh: refreshNotes } = useRacingOverview();
  const [params, setParams] = useSearchParams();
  const query = (params.get("q") ?? "").trim().toLocaleLowerCase();
  const [desk, setDesk] = useState<DeskView>("upcoming");
  const [leader, setLeader] = useState<LeaderView>("horses");
  const [stakes, setStakes] = useState<DeskView>("upcoming");
  const [note, setNote] = useState<RacingRecord | null>(null);
  const [dialog, setDialog] = useState<DashOpen | null>(null);

  const data = race.data;
  const has = (...values: (string | null | undefined)[]) =>
    !query || values.some((v) => v?.toLocaleLowerCase().includes(query));
  const raceMatch = (r: OverviewRace) =>
    has(r.track, r.raceName, r.raceClass, ...("placings" in r ? (r as OverviewResult).placings.flatMap((p) => [p.name, p.jockey, p.trainer]) : []));
  const upcoming = (data?.upcoming ?? []).filter(raceMatch);
  const results = (data?.results ?? []).filter(raceMatch);
  const stakesUpcoming = (data?.stakes.upcoming ?? []).filter(raceMatch);
  const stakesResults = (data?.stakes.results ?? []).filter(raceMatch);
  const horseLeaders = (data?.leaders.horses ?? []).filter((h) => has(h.name, h.trainer, h.jockey));
  const peopleLeaders = (kind: "jockeys" | "trainers") => (data?.leaders[kind] ?? []).filter((p) => has(p.name));
  const inForm = (data?.inForm ?? []).filter((h) => has(h.name, h.trainer, h.jockey));
  const notes = (notesData?.sections.notes ?? []).filter((r) => has(r.name, r.category, r.summary));
  const featured = stakesUpcoming[0] ?? upcoming[0];
  // Meetings page: upcoming = today and the next 2 days; results = the last 7 days.
  const dayNow = data?.today ?? localToday();
  const stageRaceKeys = new Set(
    [featured, ...upcoming.filter((race) => !featured || `${race.code}${race.date}${race.slug}${race.raceNumber}` !== `${featured.code}${featured.date}${featured.slug}${featured.raceNumber}`).slice(0, 3)]
      .filter(Boolean)
      .map((race) => `${race!.code}${race!.date}${race!.slug}${race!.raceNumber}`),
  );
  const deskUpcoming = clean
    ? upcoming.filter((race) => !stageRaceKeys.has(`${race.code}${race.date}${race.slug}${race.raceNumber}`))
    : upcoming;
  const deskMode: DeskView = clean && desk === "upcoming" && deskUpcoming.length === 0 && results.length > 0 ? "results" : desk;
  const deskRows = deskMode === "upcoming" ? deskUpcoming : results;
  const hideDesk = clean && !!data && upcoming.length > 0 && deskUpcoming.length === 0 && results.length === 0;
  const deskAll =
    deskMode === "upcoming"
      ? `/stayblz-data?from=${dayNow}&to=${shiftDay(dayNow, 2)}`
      : `/stayblz-data?from=${shiftDay(dayNow, -6)}&to=${dayNow}`;
  const stakesAll =
    stakes === "upcoming"
      ? `/stayblz-data?from=${dayNow}&to=${shiftDay(dayNow, 2)}`
      : `/stayblz-data?from=${shiftDay(dayNow, -6)}&to=${dayNow}`;
  const stakesRows = stakes === "upcoming" ? stakesUpcoming : stakesResults;
  /** "Showing 10 …" / "N …" with the See all link under a capped table. */
  const tableFoot = (rows: unknown[], noun: [string, string], all: string, label: string) =>
    rows.length > 0 && (
      <div className="gd-table-foot">
        <span>{rows.length > deskLimit ? `Showing ${deskLimit} ${noun[1]}` : `${rows.length} ${rows.length === 1 ? noun[0] : noun[1]}`}</span>
        <Link className="gd-see-all" to={all}>
          <span>{label}</span> <Arrow />
        </Link>
      </div>
    );
  const loading = !data && race.refreshing;
  const disabled = race.enabled === false;

  const empty = loading
    ? "Loading race data…"
    : disabled && !data
      ? "Race data isn't available right now."
      : !data && race.error
        ? "Race data is unavailable. Use Refresh to try again."
        : data?.building
          ? "Race data is still loading on the server. This can take a minute."
          : query
            ? "Nothing matches your search."
            : clean && desk === "upcoming" && upcoming.length
            ? "The next races are on the card above."
            : "No races are listed for this view. Open Entries & Results to see every meeting.";
  const openRace = (r: OverviewRace) => {
    const where = whereOfRace(r);
    if (where) setDialog({ kind: "race", where });
  };
  const refresh = () => {
    setVersion((v) => v + 1);
    refreshNotes();
  };

  const seg = <K extends string>(keys: K[], labels: Record<K, string>, active: K, change: (key: K) => void, label: string) => (
    <div className="gd-seg" role="group" aria-label={label}>
      {keys.map((key) => (
        <button type="button" key={key} aria-pressed={active === key} onClick={() => change(key)}>
          {labels[key]}
        </button>
      ))}
    </div>
  );

  const raceName = (r: OverviewRace) => (
    <button type="button" className="ov-record-name" onClick={() => openRace(r)} disabled={r.raceNumber === null}>
      {r.raceName ?? `Race ${r.raceNumber ?? ""}`}
      <span>{[r.raceNumber ? `Race ${r.raceNumber}` : null, stakesLabel(r.raceClass), r.stakes && !/stake/i.test(r.raceClass ?? "") ? "Stakes" : null].filter(Boolean).join(" · ")}</span>
      <RaceMoneyPills race={r} />
    </button>
  );
  const upcomingTable = (rows: OverviewRace[], label: string) => (
    <div className="gd-table" role="region" aria-label={label} tabIndex={0}>
      {clean && rows.length ? (
        <ul className="gd-race-cards">
          {rows.map((r) => (
            <li key={`${r.code}${r.date}${r.slug}${r.raceNumber}`}>
              <button type="button" onClick={() => openRace(r)} disabled={r.raceNumber === null}>
                <small>{when(r)}</small>
                <strong>{r.raceName ?? `Race ${r.raceNumber ?? ""}`}</strong>
                <span>{[r.track ?? r.slug, r.raceNumber ? `Race ${r.raceNumber}` : ""].filter(Boolean).join(" · ")}</span>
                <RaceMoneyPills race={r} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {rows.length ? (
        <table className="ov-table">
          <thead>
            <tr>
              <th>When</th>
              <th>Race</th>
              <th>Track</th>
              <th>Distance</th>
              <th>Runners</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.code}${r.date}${r.slug}${r.raceNumber}`}>
                <td>{when(r)}</td>
                <th scope="row">{raceName(r)}</th>
                <td>
                  {r.track ?? r.slug}
                  <small className="gd-cell-sub">{[codeName(r.code), regionName(r.country)].join(" · ")}</small>
                </td>
                <td>{usDistance(r.distance) || "—"}</td>
                <td>{r.runners || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="ov-empty" role="status">{empty}</p>
      )}
    </div>
  );
  const resultsTable = (rows: OverviewResult[], label: string) => (
    <div className="gd-table" role="region" aria-label={label} tabIndex={0}>
      {clean && rows.length ? (
        <ul className="gd-race-cards">
          {rows.map((r) => {
            const win = placeName(r, 1);
            return (
              <li key={`${r.code}${r.date}${r.slug}${r.raceNumber}`}>
                <button type="button" onClick={() => openRace(r)} disabled={r.raceNumber === null}>
                  <small>{[shortDay(r.date), r.track ?? r.slug].filter(Boolean).join(" · ")}</small>
                  <strong>{win?.name ?? r.raceName ?? `Race ${r.raceNumber ?? ""}`}</strong>
                  <span>{r.raceName ?? `Race ${r.raceNumber ?? ""}`}</span>
                  <RaceMoneyPills race={r} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {rows.length ? (
        <table className="ov-table">
          <thead>
            <tr>
              <th>Race</th>
              <th>Winner</th>
              <th>Jockey / driver</th>
              <th>Trainer</th>
              <th>2nd · 3rd</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const win = placeName(r, 1);
              return (
                <tr key={`${r.code}${r.date}${r.slug}${r.raceNumber}`}>
                  <th scope="row">
                    {raceName(r)}
                    <small className="gd-cell-sub">{[shortDay(r.date), r.track ?? r.slug].join(" · ")}</small>
                  </th>
                  <td>
                    {win ? (
                      <button type="button" className="ov-text-button gd-winner" onClick={() => setDialog({ kind: "horse", name: win.name, code: r.code })}>
                        {win.name}
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{win?.jockey ?? "—"}</td>
                  <td>{win?.trainer ?? "—"}</td>
                  <td>{[placeName(r, 2)?.name, placeName(r, 3)?.name].filter(Boolean).join(" · ") || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="ov-empty" role="status">{empty}</p>
      )}
    </div>
  );
  const leaderTable = () => {
    const horses = leader === "horses";
    const people = horses ? [] : peopleLeaders(leader);
    const count = horses ? horseLeaders.length : people.length;
    return (
      <div className="gd-table" role="region" aria-label={`${LEADER_LABELS[leader]} leaders`} tabIndex={0}>
        {count ? (
          <table className="ov-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Name</th>
                <th>{horses ? "Starts" : "Rides"}</th>
                <th>Wins</th>
                <th>Win %</th>
              </tr>
            </thead>
            <tbody>
              {horses
                ? (clean ? horseLeaders.slice(0, CLEAN_LIMIT) : horseLeaders).map((h, i) => (
                    <tr key={`${h.code}${h.name}`}>
                      <td>{String(i + 1).padStart(2, "0")}</td>
                      <th scope="row">
                        <button type="button" className="ov-record-name" onClick={() => setDialog({ kind: "horse", name: h.name, code: h.code })}>
                          {h.name}
                          <span>{[codeName(h.code), h.trainer].filter(Boolean).join(" · ")}</span>
                        </button>
                      </th>
                      <td>{h.starts}</td>
                      <td>{h.wins}</td>
                      <td>{pct(h.winRate)}</td>
                    </tr>
                  ))
                : (clean ? people.slice(0, CLEAN_LIMIT) : people).map((p, i) => (
                    <tr key={p.name}>
                      <td>{String(i + 1).padStart(2, "0")}</td>
                      <th scope="row">
                        <button
                          type="button"
                          className="ov-record-name"
                          onClick={() => setDialog({ kind: "stats", target: { kind: p.kind, name: p.name, summary: p } })}
                        >
                          {p.name}
                          <span>{p.upcoming ? `${p.upcoming} entered` : `${p.tracks} tracks`}</span>
                        </button>
                      </th>
                      <td>{p.rides}</td>
                      <td>{p.wins}</td>
                      <td>{pct(p.winRate)}</td>
                    </tr>
                  ))}
            </tbody>
          </table>
        ) : (
          <p className="ov-empty" role="status">{empty}</p>
        )}
      </div>
    );
  };

  const updated = data?.updatedAt ? fmtTime(data.updatedAt, { hour: "numeric", minute: "2-digit", timeZoneName: "short" }) : null;
  const statusError = (!data && !!race.error) || (disabled && !data);
  const savedNote = savedRacingNote(data);
  const statusText = savedNote
    ? savedNote
    : disabled
    ? "Race data isn't available right now."
    : race.error
      ? `${race.error}${data ? " Showing the last race data loaded." : ""}`
      : !data
        ? "Loading US & Canada race data…"
        : data.building
          ? "Race data is loading on the server for the first time…"
          : `US & Canada race data${updated ? ` · Updated ${updated}` : ""}`;
  const trackOptions = data?.tracks ?? [];

  return (
    <div className={`gd${clean ? " gd-clean" : ""}`}>
      <GettingStarted />
      <DashboardStage
        user={user}
        featured={featured}
        upcoming={upcoming}
        stakes={stakesUpcoming}
        loading={loading}
        aiLive={ai?.live === true}
        version={version}
        onRace={openRace}
        compact={clean}
        stakesHref={clean ? `/stayblz-data?from=${dayNow}&to=${shiftDay(dayNow, 2)}` : undefined}
      />
      {clean ? (
        <RolePulse
          shownHorseKeys={(watch.data?.horses ?? []).slice(0, clean ? CLEAN_LIMIT : 6).map((horse) => horse.key)}
          user={user}
          overview={data}
          horses={watch.data?.horses ?? []}
          horsesLoading={watch.loading}
          onRace={openRace}
        />
      ) : null}

      {/* ---------- Toolbar ---------- */}
      <div className="gd-toolbar gx-glass">
        {/* A background data load: announced politely (status), never as an alert. */}
        <div className={`gd-status${statusError ? " is-error" : ""}`} role="status">
          <span className="gd-status-dot" aria-hidden="true" />
          <span>{statusText}</span>
        </div>
        <div className="gd-toolbar-controls">
          <TrackMenu value={track} tracks={trackOptions} onChange={setTrack} />
          <button
            type="button"
            className={`gd-btn${race.refreshing || notesRefreshing ? " is-busy" : ""}`}
            onClick={refresh}
            disabled={race.refreshing}
          >
            <RefreshIcon />
            {race.refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      {query && (
        <div className="gd-search-summary" role="status">
          <div>
            <strong>Search: “{params.get("q")}”</strong>
            <span>Search covers what's shown here. Open Entries &amp; Results to search every horse and person.</span>
          </div>
          <button type="button" className="gd-btn gd-btn-ghost" onClick={() => setParams({})}>
            Clear search
          </button>
        </div>
      )}

      {/* ---------- Section jumps ---------- */}
      {clean ? null : (
      <nav className="gd-jumps gx-glass" aria-label="Overview sections">
        {visible.map((id, index) => (
          <a href={`#${id}`} key={id}>
            <span className="gd-jump-num" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            {SECTION_JUMP[id]}
          </a>
        ))}
      </nav>
      )}

      <div className="gd-layout">
        <div className="gd-primary">
          <SinceLastVisit hideShown={clean} />
          {visible.map((id, index) => {
            const number = String(index + 1).padStart(2, "0");
            if (id === "your-horses")
              return (
                <Section
                  key={id}
                  id="your-horses"
                  number={number}
                  title="Your horses"
                  subtitle="Tracked in Virtual Stayblz and your own horses: who's entered and how they ran"
                  link="/my-racing?tab=virtual"
                >
                  <YourHorsesPanel version={version} query={query} cap={clean ? CLEAN_LIMIT : undefined} crest={clean} hideEntry={clean} onRace={(where) => setDialog({ kind: "race", where })} />
                </Section>
              );
            if (id === "nominations")
              return (
                <div key={id} id="nominations">
                  <UpcomingCard />
                </div>
              );
            if (id === "claim-game")
              return (
                <Section key={id} id="claim-game" number={number} title="Claim Game" subtitle="Value standouts from today's claiming races" link="/claim-game">
                  <ClaimStandouts crest={clean} />
                </Section>
              );
            if (id === "workouts")
              return (
                <Section key={id} id="workouts" number={number} title="Workouts" subtitle="Published morning work" link="/racing-records/workouts">
                  <WorkoutPeek limit={clean ? CLEAN_LIMIT : 4} crest={clean} />
                </Section>
              );
            if (id === "breeding")
              return (
                <Section key={id} id="breeding" number={number} title="Breeding" subtitle="Stallions, mares, and registry papers" link="/stallions">
                  <BreedingPeek />
                </Section>
              );
            if (id === "ai-tools")
              return (
                <Section key={id} id="ai-tools" number={number} title="Stayblz AI" subtitle="Race briefings and barn tools" link="/ai">
                  <Link className="gd-focus-link" to="/ai">
                    <StayblzAiIcon size={34} />
                    <span>
                      <strong>Open Stayblz AI</strong>
                      <small>Drafts stay marked Not checked</small>
                    </span>
                  </Link>
                </Section>
              );
            if (id === "racing-desk")
              return hideDesk ? null : (
          <Section
            key={id}
            id="racing-desk"
            number={number}
            title="Entries & results"
            subtitle="US & Canada race cards and results"
            link={deskAll}
          >
            {clean ? null : (
            <div className="gd-racing-top">
              <div className="gd-feature">
                <div className="gd-kicker">{featured?.stakes ? "Next stakes race" : "Next race"}</div>
                <h3>{featured?.raceName ?? (featured ? `Race ${featured.raceNumber}` : "Upcoming races")}</h3>
                {featured ? (
                  <>
                    <ul className="gd-meta">
                      {[featured.track, when(featured), usDistance(featured.distance), featured.raceClass, featured.runners ? `${featured.runners} runners` : null]
                        .filter(Boolean)
                        .map((m) => (
                          <li key={String(m)}>{m}</li>
                        ))}
                    </ul>
                    <RaceMoneyPills race={featured} prominent />
                  </>
                ) : (
                  <p>{loading ? "Loading race data…" : "See upcoming meetings and race cards in Entries & Results."}</p>
                )}
                {featured && featured.raceNumber !== null ? (
                  <button type="button" className="gd-btn" onClick={() => openRace(featured)}>
                    Race card <Arrow />
                  </button>
                ) : (
                  <Link className="gd-btn" to="/stayblz-data">
                    See meetings <Arrow />
                  </Link>
                )}
              </div>
              <div className="gd-race-links">
                {[
                  ["/stayblz-data", "Meetings", "Race cards, form and results"],
                  ["/stayblz-data?tab=horses", "Horses", "Every US & Canada horse A–Z"],
                  ["/stayblz-data?tab=stats", "Jockeys & trainers", "30-day stats"],
                ].map(([to, title, sub]) => (
                  <Link key={to} to={to} className="gd-tile">
                    <span>
                      <strong>{title}</strong>
                      <small>{sub}</small>
                    </span>
                    <Arrow />
                  </Link>
                ))}
              </div>
            </div>
            )}
            <div className="gd-panel-toolbar">
              {seg<DeskView>(["upcoming", "results"], DESK_LABELS, deskMode, setDesk, "Entries and results view")}
              <span>{deskMode === "upcoming" ? "Next races, soonest first" : "Latest results"}</span>
            </div>
            {deskMode === "upcoming"
              ? upcomingTable(deskUpcoming.slice(0, deskLimit), "Upcoming races")
              : resultsTable(results.slice(0, deskLimit), "Latest results")}
            {deskMode === "upcoming"
              ? tableFoot(deskRows, ["race", "next races"], deskAll, "See all entries")
              : tableFoot(deskRows, ["result", "latest results"], deskAll, "See all results")}
          </Section>
              );
            if (id === "leaderboard")
              return (
          <Section key={id} id="leaderboard" number={number} title="Leaders" subtitle="Horses, jockeys and trainers" link="/stayblz-data?tab=stats">
            <div className="gd-panel-toolbar">
              {seg<LeaderView>(["horses", "jockeys", "trainers"], LEADER_LABELS, leader, setLeader, "Leaderboard view")}
              <span>By wins · US &amp; Canada, last 30 days</span>
            </div>
            {clean ? (
              <ol className="gd-form-list">
                {(leader === "horses" ? horseLeaders : peopleLeaders(leader)).slice(0, CLEAN_LIMIT).map((row) => (
                  <li key={"code" in row ? `${row.code}${row.name}` : row.name}>
                    <button
                      type="button"
                      className="ov-text-button"
                      onClick={() =>
                        "code" in row
                          ? setDialog({ kind: "horse", name: row.name, code: row.code })
                          : setDialog({ kind: "stats", target: { kind: row.kind, name: row.name, summary: row } })
                      }
                    >
                      {row.name}
                    </button>
                    <span>{"wins" in row ? `${row.wins} wins` : ""}</span>
                  </li>
                ))}
              </ol>
            ) : leaderTable()}
          </Section>
              );
            if (id === "in-form")
              return (
          <Section key={id} id="in-form" number={number} title="In form" subtitle="Horses winning and placing most often" link="/stayblz-data?tab=horses">
            {inForm.length ? (
              clean ? (
                <ol className="gd-form-list">
                  {inForm.filter((h) => !horseLeaders.slice(0, CLEAN_LIMIT).some((leader) => leader.name === h.name)).slice(0, CLEAN_LIMIT).map((h) => (
                    <li key={`${h.code}${h.name}`}>
                      <button type="button" className="ov-text-button" onClick={() => setDialog({ kind: "horse", name: h.name, code: h.code })}>
                        {h.name}
                      </button>
                      <span>
                        {h.wins} wins from {h.starts} · Form {h.form || "—"}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <>
                  <div className="gd-insights">
                    {inForm.slice(0, 3).map((h, i) => (
                      <button
                        type="button"
                        key={`${h.code}${h.name}`}
                        className={`gd-insight${i === 0 ? " is-top" : ""}`}
                        onClick={() => setDialog({ kind: "horse", name: h.name, code: h.code })}
                      >
                        <span className="gd-insight-label">{i === 0 ? "Most in form" : `Rank ${i + 1}`}</span>
                        <strong className="gd-insight-figure">
                          {h.wins}
                          <small>{h.wins === 1 ? "win" : "wins"} from {h.starts}</small>
                        </strong>
                        <span
                          className="gd-meter"
                          aria-hidden="true"
                          style={{ ["--gd-fill" as string]: `${Math.max(8, Math.round(h.winRate * 100))}%` }}
                        />
                        <b>
                          {h.name} <Arrow />
                        </b>
                        <span className="gd-insight-meta">
                          Form {h.form || "—"} · {pct(h.winRate)} wins
                        </span>
                      </button>
                    ))}
                  </div>
                  {inForm.length > 3 && (
                    <ol className="gd-form-list" start={4}>
                      {inForm.slice(3).map((h) => (
                        <li key={`${h.code}${h.name}`}>
                          <button type="button" className="ov-text-button" onClick={() => setDialog({ kind: "horse", name: h.name, code: h.code })}>
                            {h.name}
                          </button>
                          <span>
                            {h.wins}–{h.starts} · Form {h.form || "—"}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </>
              )
            ) : (
              <p className="gd-empty">{empty}</p>
            )}
            <p className="gd-footnote">
              From US &amp; Canada results over the last 30 days (two runs or more). Form shows the latest finish first.
            </p>
          </Section>
              );
            if (id === "stakes")
              return (
          <Section key={id} id="stakes" number={number} title="Stakes" subtitle="Stakes and graded races" link={stakesAll}>
            {clean ? (
              <p className="gd-empty">
                <Link className="gd-btn" to={stakesAll}>See all stakes</Link>
              </p>
            ) : (
              <>
            <div className="gd-panel-toolbar">
              {seg<DeskView>(["upcoming", "results"], DESK_LABELS, stakes, setStakes, "Stakes view")}
            </div>
            {stakes === "upcoming"
              ? upcomingTable(stakesUpcoming.slice(0, deskLimit), "Upcoming stakes races")
              : resultsTable(stakesResults.slice(0, deskLimit), "Stakes results")}
            {stakes === "upcoming"
              ? tableFoot(stakesRows, ["stakes race", "next stakes races"], stakesAll, "See all stakes")
              : tableFoot(stakesRows, ["stakes result", "latest stakes results"], stakesAll, "See all stakes results")}
              </>
            )}
          </Section>
              );
            if (id === "my-racing")
              return (
          <div key={id} className="gd-legacy gx-glass">
            <MyRacingPanel number={number} compact={clean} />
          </div>
              );
            if (id === "racing-notes")
              return (
          <Section key={id} id="racing-notes" number={number} title="Racing news" subtitle="News and race updates" link="/racing-records/notes">
            {notesError && notes.length > 0 && <LoadNotice loading={false} error={notesError} hasData loadingText="Loading racing news…" onRetry={refreshNotes} crest={clean} />}
            {clean && notesError && !notes.length ? (
              <p className="gd-note-error" role="status">
                Racing news couldn't load.{" "}
                <button type="button" className="gd-link-btn" onClick={refreshNotes}>Retry</button>
              </p>
            ) : notes.length ? (
              <div className="gd-notes">
                {(clean ? notes.slice(0, CLEAN_LIMIT) : notes).map((r) => (
                  <button type="button" key={r.id} className="gd-note" onClick={() => setNote(r)}>
                    <span className="gd-chip">{r.category ?? "Racing note"}</span>
                    <h3>{r.name}</h3>
                    <p>{r.summary}</p>
                    <span className="gd-note-cta">
                      Read note <Arrow />
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <LoadNotice
                loading={!notesData && notesRefreshing}
                error={!notesData ? notesError : ""}
                hasData={false}
                loadingText="Loading racing news…"
                onRetry={refreshNotes}
                crest={clean}
              />
            )}
            {notes.length === 0 && notesData && !notesRefreshing && (
              <p className="gd-empty">{query ? "Nothing in racing news matches your search." : "Racing news will show here when a note is published."}</p>
            )}
          </Section>
              );
            return null;
          })}
        </div>

        {/* ---------- Right rail ---------- */}
        <aside className="gd-rail" aria-label="Your racing tools">
          {clean ? null : (
          <section className="gd-card gd-welcome gx-glass">
            <span className="gd-kicker">Your account</span>
            <h2>
              Welcome back,
              <br />
              <span className="gd-gradient-text">
                {user?.profile?.firstName || user?.displayName || "member"}
              </span>
              .
            </h2>
            <p>View your saved horses, notes, and messages.</p>
            <Link className="gd-btn" to="/account">
              Manage your account <Arrow />
            </Link>
          </section>
          )}

          <InviteShareCard />

          {clean ? null : (
          <>
          <section className="gd-card gx-glass" aria-labelledby="gd-quick">
            <div className="gd-card-head">
              <h2 id="gd-quick">Quick links</h2>
            </div>
            <div className="gd-quick-links">
              {[
                ["/messages", "Messages", "Private conversations"],
                ["/my-racing", "Virtual Stayblz", "Horses, families & people"],
                ["/my-racing?tab=notes", "My notes", "Notes only you can see"],
                ["/my-racing?tab=alerts", "Alert settings", "Choose which updates you want"],
              ].map(([to, label, sub], i) => (
                <Link key={to} to={to}>
                  <span className="gd-link-num">0{i + 1}</span>
                  <span className="gd-link-text">
                    <strong>{label}</strong>
                    <small>{sub}</small>
                  </span>
                  <span className="gd-link-arrow" aria-hidden="true">→</span>
                </Link>
              ))}
            </div>
          </section>

          <section className="gd-card gx-glass" aria-labelledby="gd-latest">
            <div className="gd-card-head">
              <h2 id="gd-latest">Latest information</h2>
            </div>
            <div className="gd-directory">
              {[
                ["/stayblz-data", "Meetings & race cards"],
                ["/stayblz-data?tab=horses", "Horses A–Z"],
                ["/stayblz-data?tab=stats", "Jockey statistics"],
                ["/stayblz-data?tab=stats&kind=trainer", "Trainer statistics"],
                [RACE_HORSES_PATH, "Track a racing horse"],
                ["/racing-records/notes", "Race day changes & notices"],
              ].map(([to, label]) => (
                <Link key={to} to={to}>
                  {label}
                  <Arrow />
                </Link>
              ))}
            </div>
          </section>

          <section className="gd-card gd-editorial gx-glass" aria-labelledby="gd-stable">
            <span className="gd-kicker">For stable owners and teams</span>
            <h2 id="gd-stable">Stable tools</h2>
            <p>
              Manage horses, training, and team updates. Create a stable or join
              one with an invitation.
            </p>
            <div className="gd-directory">
              <Link to="/workspace">Stable updates <Arrow /></Link>
              <Link to="/inventory">Horse records <Arrow /></Link>
              <Link to="/tracker">Horse tracking <Arrow /></Link>
              <Link to="/team-messages">Team messages <Arrow /></Link>
              <Link to="/stables">Stables and team access <Arrow /></Link>
            </div>
          </section>

          {ai?.live ? (
            <section className="gd-card gx-glass" aria-labelledby="gd-ai-rail">
              <div className="gd-card-head">
                <h2 id="gd-ai-rail">Stayblz AI</h2>
                <span className="gd-pill">AI</span>
              </div>
              <Link className="gd-focus-link" to="/ai">
                <StayblzAiIcon size={28} />
                <span>
                  <strong>Open Stayblz AI</strong>
                  <small>Race briefings and barn tools</small>
                </span>
              </Link>
            </section>
          ) : null}

          <section className="gd-card gd-availability gx-glass" aria-labelledby="gd-data">
            <div className="gd-card-head">
              <h2 id="gd-data">Data &amp; services</h2>
              <span className="gd-chip gd-chip-warn">Preview</span>
            </div>
            <p>
              Race data covers the United States and Canada: about the last
              30 days and the next 2, updated every 30 minutes. Race videos,
              past performance reports and betting pools are not available yet.
            </p>
            <p>
              You can use follows, notes, and personal messages without joining
              a stable. Choose{" "}
              <Link to="/account/notifications">bell and Web Push alerts</Link> in{" "}
              <Link to="/my-racing?tab=alerts">Alert settings</Link>.
            </p>
          </section>
          </>
          )}
        </aside>
      </div>

      {note && <RecordDialog record={note} kind="notes" onClose={() => setNote(null)} />}
      {dialog && (
        <Suspense fallback={null}>
          <DashboardDialogs open={dialog} onOpen={setDialog} />
        </Suspense>
      )}
    </div>
  );
}