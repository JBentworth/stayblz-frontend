import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { StayblzLoading } from "../StartupLoader";
import { community, type Horse, type Post } from "../community/api";
import { billingApi, money, type Invoice } from "../billing/billingApi";
import { auctionApi } from "../auction/api";
import type { AuctionSale } from "../auction/types";
import { followsApi, type Follow } from "../racing/follows";
import { nominationsApi, type ScheduleItem } from "../../nominations/api";
import { dedupeScheduleItems } from "../../nominations/calendarDedupe";
import { dayLabel, horseLabel } from "../../nominations/format";
import { useFeatures } from "../../features/flags";
import { useWorkspace } from "../../workspace";
import { useLiveBroadcasts } from "../../tv/useLiveBroadcasts";
import type { Overview, OverviewRace, OverviewResult } from "../stayblz-data/formfavApi";
import { clock } from "../stayblz-data/formfavUi";
import { raceMoneyView, readRaceMoney } from "../stayblz-data/raceMoney";
import { dateLabel } from "../racing/format";
import { zoneDateInput } from "../../appTime";
import type { User } from "../../types";
import { personasFor } from "./dashboardProfile";
import { shiftIso, type WatchHorse } from "./raceWatch";
import { FinishBars, RateDonut } from "./DashCharts";

const shortDay = (iso: string) => dateLabel(iso, "short").replace(/,? \d{4}$/, "");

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

function entryDay(iso: string) {
  const day = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const today = zoneDateInput();
  if (day === today) return "Today";
  if (day === shiftIso(today, 1)) return "Tomorrow";
  return shortDay(day);
}

function nextMeta(horse: WatchHorse) {
  const next = horse.race?.nextEntry ?? null;
  const row = next && typeof next === "object" ? (next as Record<string, unknown>) : null;
  const date = entryText(row, ["date", "raceDate", "race_date"]);
  const start = entryText(row, ["startTime", "start_time"]);
  const track = entryText(row, ["track"]);
  const raceNumber = typeof next?.raceNumber === "number" ? next.raceNumber : entryNumber(row, ["raceNumber", "race_number"]);
  const day = date ? entryDay(date) : "";
  const time = start && !/^\d{4}-\d{2}-\d{2}$/.test(start) ? clock(start) : null;
  return { next, date: date.slice(0, 10), startTime: start || null, raceNumber, day, time, track, soon: day === "Today" || day === "Tomorrow" };
}

function countdown(iso: string | null, now: number) {
  if (!iso) return null;
  const ms = Date.parse(iso) - now;
  if (!Number.isFinite(ms)) return null;
  if (ms <= 0) return "Post time reached";
  const minutes = Math.max(1, Math.round(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

function owned(horse: WatchHorse) {
  return horse.lists.some((list) => list.kind === "owned");
}

function inBarn(horse: WatchHorse) {
  return horse.lists.some((list) => list.kind === "stable" || list.kind === "owned");
}

function dashMoney(cents: number) {
  const dollars = cents / 100;
  if (Number.isInteger(dollars)) {
    return dollars.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  }
  return money(cents);
}

function finishTone(position: number | null | undefined) {
  if (!position) return "";
  if (position === 1) return "is-win";
  if (position <= 3) return "is-place";
  return "";
}

export default function RolePulse({
  user,
  overview,
  horses,
  horsesLoading,
  onRace,
}: {
  user: User | null;
  overview: Overview | null;
  horses: WatchHorse[];
  horsesLoading: boolean;
  onRace: (race: OverviewRace) => void;
}) {
  const flags = useFeatures();
  const { stables } = useWorkspace();
  const liveTv = useLiveBroadcasts();
  const personas = personasFor(user);
  const [now, setNow] = useState(() => Date.now());
  const [follows, setFollows] = useState<Follow[] | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [ownedHorses, setOwnedHorses] = useState<Horse[] | null>(null);
  const [bills, setBills] = useState<Invoice[] | null>(null);
  const [deadlines, setDeadlines] = useState<ScheduleItem[] | null>(null);
  const [sales, setSales] = useState<AuctionSale[] | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    followsApi
      .list(controller.signal)
      .then((body) => {
        if (!controller.signal.aborted) setFollows(Array.isArray(body.follows) ? body.follows : []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFollows([]);
      });
    community
      .feed("following", null, controller.signal)
      .then((body) => {
        if (!controller.signal.aborted) setPosts(Array.isArray(body.posts) ? body.posts.slice(0, 3) : []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setPosts([]);
      });
    community
      .me()
      .then(async (mine) => {
        if (!mine.person) {
          if (!controller.signal.aborted) setOwnedHorses([]);
          return;
        }
        const listed = await community.personHorses(mine.person.id);
        if (!controller.signal.aborted) setOwnedHorses(Array.isArray(listed.horses) ? listed.horses : []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setOwnedHorses([]);
      });
    billingApi
      .overview(controller.signal)
      .then((body) => {
        if (!controller.signal.aborted) setBills((body.bills ?? []).filter((bill) => bill.status === "open" || bill.due > 0));
      })
      .catch(() => {
        if (!controller.signal.aborted) setBills([]);
      });
    if (flags.nominationsCalendar) {
      nominationsApi
        .mySchedule("month", controller.signal)
        .then((rows) => {
          if (!controller.signal.aborted) {
            setDeadlines(
              dedupeScheduleItems(rows)
                .filter((item) => item.dueOn)
                .sort((a, b) => (a.dueOn ?? "").localeCompare(b.dueOn ?? ""))
                .slice(0, 4),
            );
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setDeadlines([]);
        });
    } else setDeadlines([]);
    auctionApi
      .sales(controller.signal)
      .then((body) => {
        if (!controller.signal.aborted) {
          const today = zoneDateInput();
          setSales(
            body.sales
              .filter((sale) => !sale.start_date || sale.start_date >= today)
              .sort((a, b) => (a.start_date ?? "9999").localeCompare(b.start_date ?? "9999"))
              .slice(0, 2),
          );
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setSales([]);
      });
    return () => controller.abort();
  }, [flags.nominationsCalendar, user?.id]);

  const hasOwned = horses.some(owned) || (ownedHorses?.some((horse) => horse.mine) ?? false);
  const hasBarn = stables.length > 0 || horses.some((horse) => horse.lists.some((list) => list.kind === "stable"));
  const showOwner = personas.includes("owner") || hasOwned;
  const showTrainer = personas.includes("trainer") || hasBarn;
  const showFan = !showOwner && !showTrainer ? true : personas.includes("fan") || personas.includes("new") || personas.includes("admin") || personas.includes("bloodstock") || personas.includes("breeder");

  const today = overview?.today ?? zoneDateInput();
  const todayRaces = (overview?.upcoming ?? []).filter((race) => race.date === today);
  const nextPost = todayRaces.find((race) => race.startTime) ?? overview?.upcoming.find((race) => race.startTime);
  const todayTracks = new Set(todayRaces.map((race) => race.slug || race.track).filter(Boolean));
  const resultsToday = (overview?.results ?? []).filter((race) => race.date === today || race.date === overview?.today);
  const topResults = [...(resultsToday.length ? resultsToday : overview?.results ?? [])]
    .map((race) => ({ race, purse: readRaceMoney(race).purse ?? 0 }))
    .sort((a, b) => b.purse - a.purse)
    .slice(0, 3);

  const entered = horses.filter((horse) => horse.race?.nextEntry);
  const weekEnd = shiftIso(today, 7);
  const startersWeek = entered.filter((horse) => {
    const date = nextMeta(horse).date;
    return date && date >= today && date <= weekEnd;
  });
  const barnHorses = horses.filter(inBarn);
  const trainerPool = barnHorses.length ? barnHorses : horses;
  const starts = trainerPool.reduce((n, horse) => n + (horse.race?.starts ?? 0), 0);
  const wins = trainerPool.reduce((n, horse) => n + (horse.race?.wins ?? 0), 0);
  const places = trainerPool.reduce((n, horse) => n + (horse.race?.places ?? 0), 0);
  const finishes = horses
    .filter((horse) => horse.race?.lastStart)
    .slice(0, 6)
    .map((horse) => ({ name: horse.name, position: horse.race?.lastStart?.position ?? null }));
  const earnings = (ownedHorses ?? []).reduce((n, horse) => n + (horse.stats?.earningsCents ?? 0), 0);
  const hasEarnings = (ownedHorses ?? []).some((horse) => horse.stats?.earningsCents != null);

  const followRows = useMemo(() => {
    const named = (follows ?? []).filter((row) => row.horse || row.person).slice(0, 4);
    return named.map((row) => {
      const name = row.horse?.name || row.person?.name || "Followed";
      const watched = horses.find((horse) => horse.name.toLocaleLowerCase() === name.toLocaleLowerCase());
      return { follow: row, name, recent: watched?.race?.recent ?? [], form: watched?.race?.recent.map((run) => run.position ?? "–").join("-") ?? "" };
    });
  }, [follows, horses]);

  if (horsesLoading && !horses.length && !overview) {
    return <StayblzLoading label="Loading your racing pulse…" />;
  }

  return (
    <section className="gd-pulse-wrap" aria-label="Your racing pulse">
      <div className="gd-pulse-grid">
        {showFan ? (
          <article className="gd-pulse-card gx-glass">
            <p className="gd-kicker">Today at the races</p>
            <h2>Racing at a glance</h2>
            <div className="gd-pulse-kpis">
              <div className="gd-pulse-kpi">
                <span>Tracks today</span>
                <strong>{overview ? overview.counts.meetingsToday || todayTracks.size : "—"}</strong>
              </div>
              <div className="gd-pulse-kpi">
                <span>Races today</span>
                <strong>{overview ? overview.counts.racesToday || todayRaces.length : "—"}</strong>
              </div>
              <div className="gd-pulse-kpi">
                <span>Next post</span>
                <strong>{countdown(nextPost?.startTime ?? null, now) ?? "—"}</strong>
              </div>
              <div className="gd-pulse-kpi">
                <span>Results in</span>
                <strong>{overview ? overview.counts.resultsToday : "—"}</strong>
              </div>
            </div>
            {overview ? (
              <p className="gd-footnote">Counts are tracks, races, results, and stakes from today's stored meetings.</p>
            ) : (
              <p className="gd-pulse-empty">Race counts show here when today's meetings load.</p>
            )}
            <Link className="gd-spot-more" to="/stayblz-data">
              Open Entries & Results
            </Link>
          </article>
        ) : null}

        {showFan ? (
          <article className="gd-pulse-card gx-glass">
            <p className="gd-kicker">Follows</p>
            <h2>Horses and trainers you follow</h2>
            {follows === null ? (
              <StayblzLoading label="Loading follows…" />
            ) : followRows.length ? (
              <ul className="gd-timeline">
                {followRows.map((row) => (
                  <li key={row.follow.id}>
                    <strong>{row.name}</strong>
                    {row.recent.length ? (
                      <span className="gd-chip-row">
                        {row.recent.slice(0, 5).map((run, index) => (
                          <span key={`${row.name}-${index}`} className={`gd-finish-chip ${finishTone(run.position)}`}>
                            {run.position ?? "–"}
                          </span>
                        ))}
                      </span>
                    ) : (
                      <small>{row.follow.next ? `Next: ${row.follow.next.track ?? "Track TBA"}` : "No recent finish stored yet."}</small>
                    )}
                    {row.recent.length ? <small>Recent finishes, newest first</small> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="gd-pulse-empty">
                <p>Follow a horse to see its form here.</p>
                <Link className="gd-btn" to="/my-racing?tab=virtual">
                  Follow a horse
                </Link>
              </div>
            )}
          </article>
        ) : null}

        {showFan ? (
          <article className="gd-pulse-card gx-glass">
            <p className="gd-kicker">Results</p>
            <h2>Top results</h2>
            {topResults.length ? (
              <ul className="gd-timeline">
                {topResults.map(({ race, purse }) => {
                  const winner = (race as OverviewResult).placings?.find((placing) => placing.position === 1);
                  return (
                    <li key={`${race.code}${race.date}${race.slug}${race.raceNumber}`}>
                      <button type="button" className="gd-link-btn" onClick={() => onRace(race)} disabled={race.raceNumber === null}>
                        <strong>{winner?.name ?? race.raceName ?? `Race ${race.raceNumber ?? ""}`}</strong>
                      </button>
                      <small>
                        {[race.track, shortDay(race.date), purse ? raceMoneyView(race).purse : "Purse not stored"].filter(Boolean).join(" · ")}
                      </small>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="gd-pulse-empty">
                <p>No stored finishes for this view yet.</p>
                <Link className="gd-btn" to="/stayblz-data">
                  See meetings
                </Link>
              </div>
            )}
            <p className="gd-footnote">Win payouts are not on the overview feed. Stored purses rank these results when the race card sends one.</p>
          </article>
        ) : null}

        {showOwner ? (
          <article className="gd-pulse-card gx-glass">
            <p className="gd-kicker">Owner</p>
            <h2>My horses</h2>
            <div className="gd-pulse-kpis">
              <div className="gd-pulse-kpi">
                <span>Horses</span>
                <strong>{horses.length}</strong>
              </div>
              <div className="gd-pulse-kpi">
                <span>Next starts</span>
                <strong>{entered.length}</strong>
              </div>
              <div className="gd-pulse-kpi">
                <span>Owned</span>
                <strong>{horses.filter(owned).length || ownedHorses?.length || 0}</strong>
              </div>
              <div className="gd-pulse-kpi">
                <span>Earnings</span>
                <strong>{hasEarnings ? dashMoney(earnings) : "—"}</strong>
              </div>
            </div>
            {finishes.length ? (
              <FinishBars finishes={finishes} label="Last finish by horse" />
            ) : (
              <div className="gd-pulse-empty">
                <p>Link a horse to race data to see recent finishes here.</p>
                <Link className="gd-btn" to="/account/horses">
                  My horses
                </Link>
              </div>
            )}
            {!hasEarnings ? <p className="gd-footnote">Earnings show when a horse record stores them.</p> : null}
          </article>
        ) : null}

        {showOwner || showTrainer ? (
          <article className="gd-pulse-card gx-glass gd-spot-card">
            <p className="gd-kicker">Your entries</p>
            <h2>Upcoming entries</h2>
            {entered.length ? (
              <ul className="gd-focus-list">
                {entered.slice(0, 4).map((horse) => {
                  const meta = nextMeta(horse);
                  return (
                    <li key={horse.key}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!meta.next || meta.raceNumber == null || !meta.date) return;
                          onRace({
                            date: meta.date,
                            code: meta.next.code,
                            timezone: meta.next.timezone,
                            track: meta.next.track,
                            slug: meta.next.slug,
                            country: meta.next.country,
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
                        <small className="gd-entry-when">
                          {[meta.track, meta.raceNumber != null ? `Race ${meta.raceNumber}` : ""].filter(Boolean).join(" · ")}
                          {meta.day ? (
                            <>
                              {meta.track || meta.raceNumber != null ? " · " : ""}
                              <span className={meta.soon ? "gd-entry-day is-soon" : "gd-entry-day"}>{meta.day}</span>
                            </>
                          ) : null}
                          {meta.time ? ` · ${meta.time}` : ""}
                        </small>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="gd-pulse-empty">
                <p>No horses are entered yet. Follow a horse to see its next start here.</p>
                <Link className="gd-btn" to="/my-racing?tab=virtual">
                  Open Virtual Stayblz
                </Link>
              </div>
            )}
          </article>
        ) : null}

        {showTrainer ? (
          <article className="gd-pulse-card gx-glass">
            <p className="gd-kicker">Trainer</p>
            <h2>Barn summary</h2>
            <div className="gd-pulse-kpis">
              <div className="gd-pulse-kpi">
                <span>Horses in care</span>
                <strong>{trainerPool.length}</strong>
              </div>
              <div className="gd-pulse-kpi">
                <span>Starters this week</span>
                <strong>{startersWeek.length}</strong>
              </div>
              <div className="gd-pulse-kpi">
                <span>Stables</span>
                <strong>{stables.length}</strong>
              </div>
              <div className="gd-pulse-kpi">
                <span>Starts stored</span>
                <strong>{starts}</strong>
              </div>
            </div>
            {starts ? (
              <figure className="gd-chart-block">
                <figcaption>
                  <strong>Win rate from stored starts</strong>
                  <span>Percent of starts</span>
                </figcaption>
                <div className="gd-donut-row">
                  <RateDonut wins={wins} places={places} starts={starts} label="Win and top-three rate from stored starts" />
                  <div className="gd-donut-legend">
                    <span>Wins {wins}</span>
                    <span>Top three {places}</span>
                    <span>Starts {starts}</span>
                  </div>
                </div>
              </figure>
            ) : (
              <div className="gd-pulse-empty">
                <p>Barn rates show here after race data stores a start.</p>
                <Link className="gd-btn" to="/workspace">
                  Open stable workspace
                </Link>
              </div>
            )}
          </article>
        ) : null}

        {showOwner && flags.nominationsCalendar ? (
          <article className="gd-pulse-card gx-glass">
            <p className="gd-kicker">Nominations</p>
            <h2>Due dates</h2>
            {deadlines === null ? (
              <StayblzLoading label="Loading nomination dates…" />
            ) : deadlines.length ? (
              <ol className="gd-timeline">
                {deadlines.map((item) => (
                  <li key={`${item.horseId}-${item.deadlineId}`}>
                    <strong>{horseLabel(item)}</strong>
                    <small>
                      {item.raceName} · {dayLabel(item.dueOn)}
                    </small>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="gd-pulse-empty">
                <p>No nomination deadlines are listed for your horses yet.</p>
                <Link className="gd-btn" to="/nominations?tab=shop">
                  Nominations shop
                </Link>
              </div>
            )}
          </article>
        ) : null}

        {showOwner ? (
          <article className="gd-pulse-card gx-glass">
            <p className="gd-kicker">Billing</p>
            <h2>Open bills</h2>
            {bills === null ? (
              <StayblzLoading label="Loading bills…" />
            ) : bills.length ? (
              <ul className="gd-timeline">
                {bills.slice(0, 3).map((bill) => (
                  <li key={bill.id}>
                    <strong>{bill.number || "Open bill"}</strong>
                    <small>
                      {money(bill.due || bill.total)}
                      {bill.dueOn ? ` · due ${dayLabel(bill.dueOn)}` : ""}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="gd-pulse-empty">
                <p>No open bills are on this account.</p>
                <Link className="gd-btn" to="/billing">
                  Open billing
                </Link>
              </div>
            )}
          </article>
        ) : null}

        <article className="gd-pulse-card gx-glass">
          <p className="gd-kicker">Coming back</p>
          <h2>TV, sales, and feeds</h2>
          <ul className="gd-timeline">
            <li>
              <Link to="/tv">
                <strong>{liveTv.anyLive ? liveTv.broadcasts[0]?.title || "Live on Stayblz TV" : "Stayblz TV"}</strong>
              </Link>
              <small>{liveTv.anyLive ? "Live now" : "No live broadcast is on right now."}</small>
            </li>
            <li>
              {sales === null ? (
                <StayblzLoading label="Loading sales…" />
              ) : sales[0] ? (
                <>
                  <Link to={`/auctions/${encodeURIComponent(sales[0].id)}`}>
                    <strong>{sales[0].name || "Sale"}</strong>
                  </Link>
                  <small>{[sales[0].house, sales[0].start_date ? shortDay(sales[0].start_date) : "Upcoming catalog"].filter(Boolean).join(" · ")}</small>
                </>
              ) : (
                <>
                  <Link to="/auctions"><strong>Auctions & Catalogs</strong></Link>
                  <small>No upcoming sale is listed yet.</small>
                </>
              )}
            </li>
            <li>
              {posts === null ? (
                <StayblzLoading label="Loading feeds…" />
              ) : posts[0] ? (
                <>
                  <Link to={`/community/posts/${posts[0].id}`}>
                    <strong>{posts[0].author?.name || "Stayblz"}</strong>
                  </Link>
                  <small>{posts[0].body.slice(0, 90) || "New post"}</small>
                </>
              ) : (
                <>
                  <Link to="/community"><strong>Feeds</strong></Link>
                  <small>Follow people to see their posts here.</small>
                </>
              )}
            </li>
          </ul>
        </article>
      </div>
    </section>
  );
}
