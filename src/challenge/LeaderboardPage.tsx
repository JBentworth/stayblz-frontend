import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  clearChallengeReadCache,
  fetchChallengeActivity,
  fetchChallengeConfig,
  fetchLeaderboard,
  fetchMyBarn,
  fetchPeriodBoards,
  fetchPoolSummary,
  fetchSlotScarcity,
  fetchYearPoolSummary,
  fillYearPoolCurrentQuarter,
  flattenBoards,
  isAbortError,
  mergeBoards,
} from "./api";
import ChallengeBreedToggle from "./ChallengeBreedToggle";
import ChallengeExplainer from "./ChallengeExplainer";
import ChallengeSubnav from "./ChallengeSubnav";
import { challengePagePath, PROGRAM_BREED_NAMES } from "./breed";
import { useChallengeBreed } from "./useChallengeBreed";
import { challengeUsesMock } from "./config";
import { money, ordinal, pointsLabel, shortDate } from "./format";
import { afterShellIdle } from "../shellIdle";
import { challengeVisitKey, peekVisit, rememberVisit } from "../visitCache";
import { countdownParts, currentQuarterId, fullYearTabLabel, periodLabel, quarterCloseDate, resolveActiveQuarter, seasonQuarterIds } from "./quarter";
import SilkDot from "./SilkDot";
import { silkFor } from "./silk";
import { foundingFillPct, foundingSlotsClaimed } from "./wavePricing";
import { foundingStallionSlots, stallionsAreUncapped } from "./foundingSlots";
import { poolSplitCopy } from "./poolSplit";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";
import { breedBadgeLabel } from "./breed";
import {
  filterConnectionStandings,
  filterLeaderboardHorses,
  industrySplit,
  rankNationwideHorses,
  rollupBreeders,
  rollupFarms,
  rollupOwners,
  rollupStallions,
} from "./standings";
import type {
  BarnDivisionStanding,
  ChallengeBreed,
  ChallengeDivisionFilter,
  ChallengeView,
  ConnectionStanding,
  LeaderboardHorse,
  LeaderboardResponse,
  MyBarnResponse,
  PoolSummary,
  YearPoolSummary,
  ChallengeActivityEvent,
  ChallengeConfig,
  SlotScarcity,
} from "./types";
import {
  CHALLENGE_DIVISION_FILTERS,
  CHALLENGE_DIVISIONS,
  CHALLENGE_VIEWS,
  DIVISION_FILTER_LABELS,
  VIEW_LABELS,
  YTD_PERIOD,
  isChallengeDivisionFilter,
  isChallengeView,
  isYtdPeriod,
} from "./types";
import { useCountUp } from "./useCountUp";
import "./challenge.css";

const ActivityTicker = lazy(() => import("./ActivityTicker"));
const SlotWaveCard = lazy(() => import("./SlotWaveCard"));
const HorseChallengeDrawer = lazy(() => import("./HorseChallengeDrawer"));

function RankDelta({ delta }: { delta: number }) {
  if (delta > 0) {
    return (
      <span className="sq-delta is-up" aria-label={`Up ${delta}`}>
        ▲ +{delta}
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span className="sq-delta is-down" aria-label={`Down ${Math.abs(delta)}`}>
        ▼ {delta}
      </span>
    );
  }
  return (
    <span className="sq-delta is-flat" aria-label="No rank change">
      —
    </span>
  );
}

function BreedBadge({ breed }: { breed: LeaderboardHorse["breed"] }) {
  const label = breedBadgeLabel(breed);
  if (!label) return null;
  return <span className={`sq-breed-badge is-${label.toLowerCase()}`}>{label}</span>;
}

function updatedAgo(updatedAt: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - updatedAt) / 1000));
  if (seconds < 5) return "Updated just now";
  if (seconds < 60) return `Updated ${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  return `Updated ${minutes}m ago`;
}

function BadgeRow({ badges }: { badges: LeaderboardHorse["badges"] }) {
  if (!badges.length) return null;
  return (
    <span className="sq-badges">
      {badges.map((badge) => (
        <span key={badge} className={`sq-badge${badge === "Pending Sustaining Fee" ? " is-warn" : ""}${badge === "Hot Streak" ? " is-hot" : ""}`}>
          {badge}
        </span>
      ))}
    </span>
  );
}

function lastWinTrack(horse: LeaderboardHorse): string | null {
  if (horse.lastRace?.finishPosition === 1) return horse.lastRace.trackName;
  return null;
}

function attributionLine(horse: LeaderboardHorse): string {
  const owner = horse.ownerName || "Owner not listed";
  const farm = horse.stallionFarmName || "Farm not listed";
  const breeder = horse.breederName || "Breeder not listed";
  return `${owner} · ${breeder} · ${horse.sireName} / ${farm}`;
}

function medalLabel(place: 1 | 2 | 3): string {
  if (place === 1) return "1st Gold";
  if (place === 2) return "2nd Silver";
  return "3rd Bronze";
}

function PodiumCard({
  horse,
  place,
  period,
  onOpen,
}: {
  horse: LeaderboardHorse;
  place: 1 | 2 | 3;
  period: string;
  onOpen: (id: string) => void;
}) {
  const payout = useCountUp(horse.projectedPayout, 900);
  const tone = place === 1 ? "gold" : place === 2 ? "silver" : "bronze";
  const winTrack = lastWinTrack(horse);
  return (
    <button type="button" className={`sq-podium-card is-${tone}`} onClick={() => onOpen(horse.horseId)}>
      <span className="sq-podium-place">{medalLabel(place)}</span>
      <span className="sq-avatar" aria-hidden="true">
        {horse.horseName
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0])
          .join("")}
      </span>
      <span className="sq-podium-name">
        <SilkDot silk={silkFor(horse.horseId)} />
        {horse.horseName}
        <BreedBadge breed={horse.breed} />
      </span>
      <HorsePedigreeLine horse={horse} />
      <span className="sq-podium-line">{attributionLine(horse)}</span>
      {winTrack ? <span className="sq-track-badge">{winTrack}</span> : null}
      <span className="sq-podium-points">{pointsLabel(horse.totalPoints)} pts</span>
      <span className="sq-podium-pay">
        {isYtdPeriod(period) ? "Projected Year Pool Share" : "Projected Quarterly Payout"}
        <strong>{money(payout)}</strong>
      </span>
      <RankDelta delta={horse.rankDelta} />
    </button>
  );
}

function ConnectionPodiumCard({ row, place }: { row: ConnectionStanding; place: 1 | 2 | 3 }) {
  const tone = place === 1 ? "gold" : place === 2 ? "silver" : "bronze";
  return (
    <article className={`sq-podium-card is-${tone}`}>
      <span className="sq-podium-place">{medalLabel(place)}</span>
      <span className="sq-avatar" aria-hidden="true">
        {row.name
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0])
          .join("")}
      </span>
      <span className="sq-podium-name">
        <SilkDot silk={silkFor(row.id)} />
        {row.name}
        <BreedBadge breed={row.breed ?? ""} />
      </span>
      <span className="sq-podium-line">{row.subtitle}</span>
      <span className="sq-podium-line">
        {row.horseCount} {row.horseCount === 1 ? "horse" : "horses"} · {row.starts} {row.starts === 1 ? "start" : "starts"}
      </span>
      <span className="sq-podium-points">{pointsLabel(row.totalPoints)} pts</span>
      <span className="sq-podium-pay">
        Projected payout
        <strong>{money(row.projectedPayout)}</strong>
      </span>
    </article>
  );
}

function SeasonOpeningCard({ title, breed }: { title: string; breed: ChallengeBreed }) {
  return (
    <section className="sq-empty sq-empty-season" aria-label={title}>
      <p className="sq-kicker">Season Opening</p>
      <h2>Season Opening — Be First on the Board</h2>
      <p>No horses on the board yet.</p>
      <p>
        The Stayblz Racing Challenge board is open. Nominate a horse or enroll a stallion to start the standings. Prize money
        follows the industry split: 80% Owner · 10% Breeder · 10% Stallion Farm.
      </p>
      <div className="sq-hero-cta">
        <Link className="sq-primary" to={challengePagePath("/challenge/nominate", breed, { role: "offspring" })}>
          Nominate a Horse
        </Link>
        <Link className="sq-choice" to={challengePagePath("/challenge/nominate", breed, { role: "stallion" })}>
          Enroll a Stallion
        </Link>
      </div>
    </section>
  );
}

function EmptyStandingsCard({ title, body, actions = false, breed = "QH" }: { title: string; body: string; actions?: boolean; breed?: ChallengeBreed }) {
  return (
    <section className="sq-empty" aria-label={title}>
      <h2>{title}</h2>
      <p>{body}</p>
      {actions ? (
        <div className="sq-hero-cta">
          <Link className="sq-primary" to={challengePagePath("/challenge/nominate", breed, { role: "offspring" })}>
            Nominate a Horse
          </Link>
          <Link className="sq-choice" to={challengePagePath("/challenge/nominate", breed, { role: "stallion" })}>
            Enroll a Stallion
          </Link>
        </div>
      ) : null}
    </section>
  );
}

function ConnectionRows({ rows }: { rows: ConnectionStanding[] }) {
  return (
    <ol className="sq-rows" start={rows[0]?.rank ?? 1}>
      {rows.map((row) => (
        <li key={row.id}>
          <div className="sq-row sq-row-static">
            <span className="sq-rank">
              <strong>{row.rank}</strong>
            </span>
            <span className="sq-row-main">
              <span className="sq-row-name">
                {row.name}
                <BreedBadge breed={row.breed ?? ""} />
              </span>
              <span className="sq-row-sub">{row.subtitle}</span>
              <span className="sq-row-sub">
                {row.horseCount} {row.horseCount === 1 ? "horse" : "horses"} · {row.starts} {row.starts === 1 ? "start" : "starts"} · {row.wins}{" "}
                {row.wins === 1 ? "win" : "wins"}
              </span>
            </span>
            <span className="sq-row-score">
              <strong>{pointsLabel(row.totalPoints)}</strong>
              <span>pts</span>
              {row.projectedPayout > 0 ? <span className="sq-row-pay">{money(row.projectedPayout)}</span> : null}
              {row.earnedPayout > 0 ? <span className="sq-row-sub">Paid {money(row.earnedPayout)}</span> : <span className="sq-row-sub">Projected share</span>}
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

function parsePeriod(value: string | null): string {
  if (isYtdPeriod(value)) return YTD_PERIOD;
  if (value && /^(\d{4})-Q([1-4])$/.test(value)) return value;
  return YTD_PERIOD;
}

type ChallengeVisit = {
  yearPool: YearPoolSummary | null;
  pool: PoolSummary | null;
  boards: LeaderboardResponse[];
  barnBoard: MyBarnResponse | null;
  activity: ChallengeActivityEvent[];
  slots: SlotScarcity | null;
  config: ChallengeConfig | null;
  activeQuarter: string | null;
};

function readChallengeVisit(period: string, breed: string): ChallengeVisit | undefined {
  return peekVisit<ChallengeVisit>(challengeVisitKey(period, breed));
}

function HorseRows({
  horses,
  tenth,
  progressMax,
  onOpen,
}: {
  horses: LeaderboardHorse[];
  tenth: LeaderboardHorse | undefined;
  progressMax: number;
  onOpen: (id: string) => void;
}) {
  if (!horses.length) return null;
  return (
    <ol className="sq-rows" start={horses[0]?.rank ?? 1}>
      {horses.map((horse) => {
        const gap = tenth ? Math.max(0, tenth.totalPoints - horse.totalPoints) : 0;
        const width = Math.min(100, (horse.totalPoints / progressMax) * 100);
        return (
          <li key={horse.horseId}>
            <button type="button" className="sq-row" onClick={() => onOpen(horse.horseId)}>
              <span className="sq-rank">
                <strong>{horse.rank}</strong>
                <RankDelta delta={horse.rankDelta} />
              </span>
              <span className="sq-row-main">
                    <span className="sq-row-name">
                      <SilkDot silk={silkFor(horse.horseId)} />
                      {horse.horseName}
                      <BreedBadge breed={horse.breed} />
                    </span>
                <HorsePedigreeLine horse={horse} />
                <span className="sq-row-sub">{attributionLine(horse)}</span>
                <span className="sq-row-sub">
                  {horse.starts} {horse.starts === 1 ? "start" : "starts"} · {horse.wins} {horse.wins === 1 ? "win" : "wins"}
                  {horse.lastRace ? ` · ${horse.lastRace.trackName ?? horse.lastRace.trackCode} ${shortDate(horse.lastRace.date)}` : ""}
                </span>
                <BadgeRow badges={horse.badges} />
                {horse.rank > 10 ? (
                  <span className="sq-gap">
                    <span className="sq-gap-bar" style={{ width: `${width}%` }} />
                    <span>{pointsLabel(gap)} pts to Top 10</span>
                  </span>
                ) : horse.rank > 1 ? (
                  <span className="sq-gap">
                    <span className="sq-gap-bar" style={{ width: `${width}%` }} />
                    <span>{pointsLabel(horse.pointsToNextTier)} pts to next rank</span>
                  </span>
                ) : null}
              </span>
              <span className="sq-row-score">
                <strong>{pointsLabel(horse.totalPoints)}</strong>
                <span>pts</span>
                {horse.rank <= 10 && horse.projectedPayout > 0 ? <span className="sq-row-pay">{money(horse.projectedPayout)}</span> : null}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export default function LeaderboardPage() {
  const [params, setParams] = useSearchParams();
  const divisionParam = params.get("division");
  const division: ChallengeDivisionFilter = isChallengeDivisionFilter(divisionParam) ? divisionParam : "ALL";
  const { breed, setBreed } = useChallengeBreed();
  const view: ChallengeView = isChallengeView(params.get("view")) ? (params.get("view") as ChallengeView) : "horses";
  const period = parsePeriod(params.get("period"));
  const visit = readChallengeVisit(period, breed);
  const [activeQuarter, setActiveQuarter] = useState<string | null>(() => visit?.activeQuarter ?? null);
  const quarterOptions = activeQuarter ? seasonQuarterIds(activeQuarter) : [];
  const fullYearLabel = activeQuarter ? fullYearTabLabel(activeQuarter) : "Full Year";
  const [pool, setPool] = useState<PoolSummary | null>(() => visit?.pool ?? null);
  const [yearPool, setYearPool] = useState<YearPoolSummary | null>(() => visit?.yearPool ?? null);
  const [boards, setBoards] = useState<LeaderboardResponse[]>(() => visit?.boards ?? []);
  const [barnBoard, setBarnBoard] = useState<MyBarnResponse | null>(() => visit?.barnBoard ?? null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(() => !(visit?.boards.length || visit?.yearPool));
  const [openHorse, setOpenHorse] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [query, setQuery] = useState("");
  const [updatedAt, setUpdatedAt] = useState(() => Date.now());
  const [activity, setActivity] = useState<ChallengeActivityEvent[]>(() => visit?.activity ?? []);
  const [slots, setSlots] = useState<SlotScarcity | null>(() => visit?.slots ?? null);
  const [config, setConfig] = useState<ChallengeConfig | null>(() => visit?.config ?? null);

  const needsNationwideBoards = division === "ALL" || view !== "horses" || query.trim().length > 0;
  const firstDivision = division === "ALL" ? "2YO_CG" : division;

  const rememberChallenge = useCallback(
    (patch: Partial<ChallengeVisit>) => {
      const key = challengeVisitKey(period, breed);
      const current = peekVisit<ChallengeVisit>(key);
      rememberVisit(key, {
        yearPool: patch.yearPool ?? current?.yearPool ?? null,
        pool: patch.pool ?? current?.pool ?? null,
        boards: patch.boards ?? current?.boards ?? [],
        barnBoard: patch.barnBoard ?? current?.barnBoard ?? null,
        activity: patch.activity ?? current?.activity ?? [],
        slots: patch.slots ?? current?.slots ?? null,
        config: patch.config ?? current?.config ?? null,
        activeQuarter: patch.activeQuarter ?? current?.activeQuarter ?? null,
      });
    },
    [period, breed],
  );

  const load = useCallback(
    async (signal?: AbortSignal, silent = false, reload = false) => {
      const held = readChallengeVisit(period, breed);
      if (!silent && !(held?.boards.length || held?.yearPool)) setLoading(true);
      setError("");
      if (reload) clearChallengeReadCache();
      try {
        const poolPeriod = isYtdPeriod(period) ? YTD_PERIOD : period;
        const boardsPromise = needsNationwideBoards
          ? fetchPeriodBoards(period, signal, breed)
          : fetchLeaderboard(firstDivision, period, signal, breed).then((board) => [board]);
        const [nextYear, nextBoards] = await Promise.all([
          fetchYearPoolSummary(signal, period, breed),
          boardsPromise,
        ]);
        if (signal?.aborted) return;
        const nextActive = resolveActiveQuarter(nextYear.currentQuarter, held?.config?.activeQuarter, currentQuarterId());
        setActiveQuarter(nextActive);
        setYearPool(nextYear);
        setBoards((current) => mergeBoards(current, nextBoards));
        setUpdatedAt(Date.now());
        setLoading(false);
        rememberChallenge({ yearPool: nextYear, boards: mergeBoards(held?.boards ?? [], nextBoards), activeQuarter: nextActive });

        const loadSecondary = () => {
          if (signal?.aborted) return;
          void fillYearPoolCurrentQuarter(nextYear, signal, breed)
            .then((filled) => {
              if (signal?.aborted) return;
              setYearPool(filled);
              rememberChallenge({ yearPool: filled });
            })
            .catch((reason) => {
              if (isAbortError(reason, signal)) return;
            });
          if (!isYtdPeriod(period) && poolPeriod !== nextActive) {
            void fetchPoolSummary(signal, poolPeriod, breed)
              .then((nextPool) => {
                if (signal?.aborted) return;
                setPool(nextPool);
                rememberChallenge({ pool: nextPool });
              })
              .catch((reason) => {
                if (isAbortError(reason, signal)) return;
              });
          } else {
            void fetchPoolSummary(signal, nextActive, breed)
              .then((nextPool) => {
                if (signal?.aborted) return;
                setPool(nextPool);
                rememberChallenge({ pool: nextPool });
              })
              .catch((reason) => {
                if (isAbortError(reason, signal)) return;
              });
          }
          void fetchChallengeConfig(signal, breed)
            .then((nextConfig) => {
              if (signal?.aborted) return;
              setConfig(nextConfig);
              const resolved = resolveActiveQuarter(nextYear.currentQuarter, nextConfig.activeQuarter, currentQuarterId());
              setActiveQuarter(resolved);
              setYearPool((current) =>
                current
                  ? {
                      ...current,
                      ownerPayoutPct: nextConfig.ownerPayoutPct,
                      breederPayoutPct: nextConfig.breederPayoutPct,
                      stallionPayoutPct: nextConfig.stallionPayoutPct,
                      trainerPayoutPct: nextConfig.trainerPayoutPct,
                      jockeyPayoutPct: nextConfig.jockeyPayoutPct,
                      pursePoolSplit: nextConfig.pursePoolSplit ?? current.pursePoolSplit,
                      adminReserveSplit: nextConfig.adminReserveSplit ?? current.adminReserveSplit,
                    }
                  : current,
              );
              rememberChallenge({ config: nextConfig, activeQuarter: resolved });
            })
            .catch((reason) => {
              if (isAbortError(reason, signal)) return;
            });
          void fetchMyBarn(isYtdPeriod(period) ? nextActive : period, signal)
            .then((nextBarn) => {
              if (signal?.aborted) return;
              setBarnBoard(nextBarn);
              rememberChallenge({ barnBoard: nextBarn });
            })
            .catch((barnError) => {
              if (isAbortError(barnError, signal)) return;
              setBarnBoard(null);
            });
          void Promise.all([fetchChallengeActivity(signal, breed), fetchSlotScarcity(signal, breed)])
            .then(([nextActivity, nextSlots]) => {
              if (signal?.aborted) return;
              setActivity(nextActivity.events);
              setSlots(nextSlots);
              rememberChallenge({ activity: nextActivity.events, slots: nextSlots });
            })
            .catch((waveError) => {
              if (isAbortError(waveError, signal)) return;
            });
        };
        if (challengeUsesMock()) loadSecondary();
        else {
          const stopIdle = afterShellIdle(loadSecondary, 500);
          signal?.addEventListener("abort", stopIdle, { once: true });
        }
      } catch (reason) {
        if (isAbortError(reason, signal)) return;
        setActiveQuarter((current) => current ?? currentQuarterId());
        const timedOut = reason instanceof Error && ((reason as { code?: string }).code === "timeout" || reason.message === "This is taking too long to load.");
        setError(
          timedOut
            ? "This is taking too long to load."
            : reason instanceof Error
              ? reason.message
              : "The Stayblz Racing Challenge dashboard could not be loaded.",
        );
        if (!signal?.aborted) setLoading(false);
      }
    },
    [period, breed, needsNationwideBoards, firstDivision, rememberChallenge],
  );

  useEffect(() => {
    if (challengeUsesMock()) return;
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void load(undefined, true);
    };
    const timer = window.setInterval(refreshIfVisible, 30000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [load]);

  useEffect(() => {
    const held = readChallengeVisit(period, breed);
    setPool(held?.pool ?? null);
    setYearPool(held?.yearPool ?? null);
    setBoards(held?.boards ?? []);
    setBarnBoard(held?.barnBoard ?? null);
    setActivity(held?.activity ?? []);
    setSlots(held?.slots ?? null);
    setConfig(held?.config ?? null);
    setActiveQuarter(held?.activeQuarter ?? null);
    setLoading(!(held?.boards.length || held?.yearPool));
  }, [period, breed]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const poolReady = Boolean(yearPool || pool);
  const poolPending = loading && !poolReady;
  const poolFailed = !loading && !poolReady;
  const bonusValue = useCountUp(yearPool?.ytdBonusPool ?? pool?.bonusPool ?? 0, 1400);
  const paidValue = useCountUp((yearPool?.ytdPaidBack ?? 0) + (yearPool?.ytdProjectedBack ?? 0), 1200);
  const closeQuarter = yearPool?.currentQuarter ?? pool?.quarter ?? (poolReady ? activeQuarter : null);
  const closeAt = closeQuarter ? quarterCloseDate(closeQuarter) : null;
  const clock = closeAt ? countdownParts(closeAt, new Date(now)) : null;
  const board = division === "ALL" ? null : (boards.find((item) => item.division === division) ?? null);
  const nationwideHorses = useMemo(() => rankNationwideHorses(flattenBoards(boards)), [boards]);

  useEffect(() => {
    if (loading || error || !boards.length) return;
    if (nationwideHorses.length > 0) return;
    if (boards.length === CHALLENGE_DIVISIONS.length) return;
    const controller = new AbortController();
    void fetchPeriodBoards(period, controller.signal, breed)
      .then((extra) => {
        if (controller.signal.aborted) return;
        setBoards((current) => mergeBoards(current, extra));
        rememberChallenge({ boards: mergeBoards(boards, extra) });
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
      });
    return () => controller.abort();
  }, [loading, error, boards, nationwideHorses.length, period, breed, rememberChallenge]);
  const owners = useMemo(() => rollupOwners(nationwideHorses), [nationwideHorses]);
  const breeders = useMemo(
    () => rollupBreeders(nationwideHorses, yearPool?.breederPayoutPct ?? 10),
    [nationwideHorses, yearPool?.breederPayoutPct],
  );
  const stallions = useMemo(() => rollupStallions(nationwideHorses), [nationwideHorses]);
  const farms = useMemo(() => rollupFarms(nationwideHorses), [nationwideHorses]);
  const searching = query.trim().length > 0;
  const horseSource = searching || division === "ALL" ? nationwideHorses : (board?.horses ?? []);
  const visibleHorses = useMemo(() => filterLeaderboardHorses(horseSource, query), [horseSource, query]);
  const visibleOwners = useMemo(() => filterConnectionStandings(owners, query), [owners, query]);
  const visibleBreeders = useMemo(() => filterConnectionStandings(breeders, query), [breeders, query]);
  const visibleStallions = useMemo(() => filterConnectionStandings(stallions, query), [stallions, query]);
  const visibleFarms = useMemo(() => filterConnectionStandings(farms, query), [farms, query]);
  const podiumHorses = searching ? [] : visibleHorses.slice(0, 3);
  const restHorses = searching ? visibleHorses : visibleHorses.slice(3);
  const tenth = (division === "ALL" ? nationwideHorses : board?.horses)?.[9];
  const split = industrySplit(yearPool?.ytdBonusPool ?? 0, {
    owner: yearPool?.ownerPayoutPct ?? 80,
    breeder: yearPool?.breederPayoutPct ?? 10,
    stallion: yearPool?.stallionPayoutPct ?? 10,
    trainer: yearPool?.trainerPayoutPct ?? 0,
    jockey: yearPool?.jockeyPayoutPct ?? 0,
  });
  const slotFilled = slots?.filled ?? yearPool?.activeStallionSlots ?? pool?.activeStallionSlots ?? 0;
  const foundingMax = foundingStallionSlots(config, slots);
  const foundingClaimed = foundingSlotsClaimed(slotFilled, foundingMax);
  const uncapped = stallionsAreUncapped(config, slots);
  const splitCopy = poolSplitCopy(
    config?.pursePoolSplit ?? yearPool?.pursePoolSplit ?? pool?.pursePoolSplit,
    config?.adminReserveSplit ?? yearPool?.adminReserveSplit ?? pool?.adminReserveSplit,
  );

  const setParam = (key: string, value: string) => {
    const copy = new URLSearchParams(params);
    copy.set(key, value);
    setParams(copy, { replace: true });
  };

  const progressMax = useMemo(() => tenth?.totalPoints || 1, [tenth]);
  const barn: BarnDivisionStanding | null = useMemo(() => {
    const inDivision = division === "ALL"
      ? null
      : barnBoard?.divisions.find((row) => row.division === division && row.horseId && row.horseName && row.rank != null);
    if (inDivision) return inDivision;
    if (barnBoard?.top?.horseId && barnBoard.top.horseName && barnBoard.top.rank != null) return barnBoard.top;
    return null;
  }, [barnBoard, division]);

  const connectionRows =
    view === "owners" ? visibleOwners : view === "breeders" ? visibleBreeders : view === "stallions" ? visibleStallions : view === "farms" ? visibleFarms : [];
  const unfilteredConnections =
    view === "owners" ? owners : view === "breeders" ? breeders : view === "stallions" ? stallions : view === "farms" ? farms : [];
  const connectionPodium = searching ? [] : connectionRows.slice(0, 3);
  const connectionRest = searching ? connectionRows : connectionRows.slice(3);
  const seasonEmpty = !loading && !error && boards.length === CHALLENGE_DIVISIONS.length && nationwideHorses.length === 0;
  const divisionBoardPending = view === "horses" && !searching && division !== "ALL" && !board;
  const nationwideBoardsPending = needsNationwideBoards && boards.length < CHALLENGE_DIVISIONS.length;
  const horsesBoardEmpty =
    view === "horses" && !loading && !error && !seasonEmpty && !searching && !divisionBoardPending && !nationwideBoardsPending && visibleHorses.length === 0;
  const connectionsBoardEmpty =
    view !== "horses" && !loading && !error && !seasonEmpty && !searching && !nationwideBoardsPending && unfilteredConnections.length === 0;

  return (
    <div className="sq-page">
      <header className="sq-hero sq-spotlight">
        <div className="sq-spotlight-layout">
          <div className="sq-spotlight-copy">
            <p className="sq-kicker">Stayblz Racing Challenge</p>
            <h1>Stayblz Racing Challenge</h1>
            <p className="sq-lede">
              The nationwide board for owners, breeders, and stallion owners and farms. Quarter Horse and Thoroughbred
              programs run separately. This board shows the {PROGRAM_BREED_NAMES[breed]} program only. Prize money follows
              Stayblz race results through the year.
            </p>
            <p className="sq-live-status">Standings update automatically from Stayblz race results throughout the year.</p>
            <div className="sq-live-row">
              <span className="sq-live-badge">
                <span className="sq-live-dot" aria-hidden="true" />
                LIVE · Auto-updating
              </span>
              <span className="sq-live-updated">{updatedAgo(updatedAt, now)}</span>
              <button type="button" className="sq-choice sq-refresh" onClick={() => void load(undefined, false, true)}>
                Refresh
              </button>
            </div>
            {challengeUsesMock() ? <p className="sq-mock-pill">Mock live data</p> : null}
            <ChallengeSubnav breed={breed} />
            <ChallengeBreedToggle breed={breed} onChange={setBreed} />
            <p className="sq-split-callout">80% Owner · 10% Breeder · 10% Stallion Farm</p>
            <div className="sq-hero-cta">
              <Link className="sq-primary" to={challengePagePath("/challenge/nominate", breed, { role: "offspring" })}>
                Nominate a Horse
              </Link>
              <Link className="sq-choice" to={challengePagePath("/challenge/nominate", breed, { role: "stallion" })}>
                Enroll a Stallion
              </Link>
            </div>
            <p className="sq-pool-sub sq-clock-line">
              Quarter close · {closeQuarter ? periodLabel(closeQuarter) : poolFailed ? "unavailable" : "—"}
              {clock ? ` · ${clock.days}d ${String(clock.hours).padStart(2, "0")}h ${String(clock.minutes).padStart(2, "0")}m` : ""}
              {yearPool ? ` · ${yearPool.daysRemaining} days remaining` : pool?.daysRemaining != null && poolReady ? ` · ${pool.daysRemaining} days remaining` : ""}
            </p>
          </div>
          <div className="sq-spotlight-kpis">
            <div className="sq-pool-card" aria-busy={poolPending}>
              <p className="sq-pool-label">Bonus Pool</p>
              <p className="sq-pool-value" aria-live="polite">
                {poolReady ? money(bonusValue) : "—"}
              </p>
              <p className="sq-pool-sub">
                {yearPool
                  ? `${money(yearPool.ytdGrossInflows)} gross inflows across ${yearPool.quartersIncluded.length} ${yearPool.quartersIncluded.length === 1 ? "quarter" : "quarters"}`
                  : pool
                    ? `${money(pool.grossInflows)} gross inflows this quarter`
                    : poolPending
                      ? "Loading pool…"
                      : "Pool unavailable"}
              </p>
              <p className="sq-pool-sub">
                {splitCopy}
              </p>
              {poolFailed ? (
                <div className="sq-pool-fallback">
                  <p className="sq-pool-sub">{error || "The bonus pool could not be loaded."}</p>
                  <button type="button" className="sq-choice" onClick={() => void load(undefined, false, true)}>
                    Retry
                  </button>
                </div>
              ) : null}
            </div>
            <div className="sq-count-card">
              <p className="sq-pool-label">Total Industry Payouts</p>
              <p className="sq-count-value">{poolReady ? money(paidValue) : "—"}</p>
              <p className="sq-pool-sub">
                {yearPool ? `${money(yearPool.ytdPaidBack)} paid · ${money(yearPool.ytdProjectedBack)} projected this quarter` : ""}
              </p>
            </div>
            <div className="sq-count-card">
              <p className="sq-pool-label">Active Nominated Horses</p>
              <p className="sq-count-value">{yearPool ? (yearPool.activeNominatedHorses || (boards.length === CHALLENGE_DIVISIONS.length ? nationwideHorses.length : "—")) : "—"}</p>
              <p className="sq-pool-sub">Owners, breeders, and stallion farms on the board</p>
            </div>
            <div className="sq-count-card">
              <p className="sq-pool-label">Founding {foundingMax} Wave</p>
              <p className="sq-count-value">
                {foundingClaimed} / {foundingMax}
              </p>
              <p className="sq-pool-sub">
                {foundingClaimed} / {foundingMax} Founding Slots Claimed
              </p>
              <p className="sq-pool-sub">
                {uncapped
                  ? `${slotFilled} stallion${slotFilled === 1 ? "" : "s"} enrolled · enrollment stays open`
                  : "Founding slots lock the renewal rate"}
              </p>
              <div className="sq-gap sq-slot-bar" aria-label={`Founding ${foundingMax} Wave ${foundingClaimed} / ${foundingMax} Founding Slots Claimed`}>
                <span className="sq-gap-bar" style={{ width: `${foundingFillPct(slotFilled, foundingMax)}%` }} />
              </div>
            </div>
          </div>
        </div>
        <ChallengeExplainer />
        <div className="sq-industry" aria-label="Prize pool support for industry participants">
          <p className="sq-pool-label">Investment support this year</p>
          <ul>
            <li>
              <span>Owners</span>
              <strong>{money(split.owner)}</strong>
            </li>
            <li>
              <span>Breeders</span>
              <strong>{money(split.breeder)}</strong>
            </li>
            <li>
              <span>Stallion owners / farms</span>
              <strong>{money(split.stallion)}</strong>
            </li>
          </ul>
        </div>
      </header>

      <Suspense fallback={null}>
        <ActivityTicker events={activity} liveEmpty={!challengeUsesMock()} />
      </Suspense>
      <Suspense fallback={null}>
        <SlotWaveCard slots={slots} config={config} recent={activity} />
      </Suspense>

      <div className="sq-tabs" role="tablist" aria-label="Standings period">
        <button
          type="button"
          role="tab"
          aria-selected={isYtdPeriod(period)}
          className={`sq-tab${isYtdPeriod(period) ? " is-on" : ""}`}
          onClick={() => setParam("period", YTD_PERIOD)}
        >
          {fullYearLabel}
        </button>
        {quarterOptions.map((quarter) => (
          <button
            key={quarter}
            type="button"
            role="tab"
            aria-selected={period === quarter}
            className={`sq-tab${period === quarter ? " is-on" : ""}`}
            onClick={() => setParam("period", quarter)}
          >
            {periodLabel(quarter)}
          </button>
        ))}
      </div>

      <div className="sq-tabs" role="tablist" aria-label="Nationwide standings">
        {CHALLENGE_VIEWS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            className={`sq-tab${view === id ? " is-on" : ""}`}
            onClick={() => setParam("view", id)}
          >
            {VIEW_LABELS[id]}
          </button>
        ))}
      </div>

      <div className="sq-filter-row">
        {view === "horses" && !searching ? (
          <div className="sq-tabs" role="tablist" aria-label="Challenge divisions">
            {CHALLENGE_DIVISION_FILTERS.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={division === id}
                className={`sq-tab${division === id ? " is-on" : ""}`}
                onClick={() => setParam("division", id)}
              >
                {DIVISION_FILTER_LABELS[id]}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <label className="sq-search">
        Search
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Horse, owner, breeder, stallion, or farm"
          aria-label="Search standings"
        />
      </label>

      {error ? (
        <div className="sq-error">
          <p>{error}</p>
          <button type="button" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : null}

      {(loading && !boards.length) || (view === "horses" && !searching && division !== "ALL" && !board && !error) || (needsNationwideBoards && boards.length < CHALLENGE_DIVISIONS.length && !error) ? (
        <div className="sq-skel-board" role="status" aria-label={`Loading the ${periodLabel(period)} standings`}>
          <span className="sq-skel sq-skel-podium" />
          <span className="sq-skel sq-skel-row" />
          <span className="sq-skel sq-skel-row" />
          <span className="sq-skel sq-skel-row" />
        </div>
      ) : null}

      {view === "horses" && podiumHorses.length ? (
        <section className="sq-podium" aria-label="Top 3 podium">
          {podiumHorses[1] ? <PodiumCard horse={podiumHorses[1]} place={2} period={period} onOpen={setOpenHorse} /> : <span />}
          {podiumHorses[0] ? <PodiumCard horse={podiumHorses[0]} place={1} period={period} onOpen={setOpenHorse} /> : null}
          {podiumHorses[2] ? <PodiumCard horse={podiumHorses[2]} place={3} period={period} onOpen={setOpenHorse} /> : <span />}
        </section>
      ) : null}

      {view !== "horses" && connectionPodium.length ? (
        <section className="sq-podium" aria-label="Top 3 podium">
          {connectionPodium[1] ? <ConnectionPodiumCard row={connectionPodium[1]} place={2} /> : <span />}
          {connectionPodium[0] ? <ConnectionPodiumCard row={connectionPodium[0]} place={1} /> : null}
          {connectionPodium[2] ? <ConnectionPodiumCard row={connectionPodium[2]} place={3} /> : <span />}
        </section>
      ) : null}

      {seasonEmpty ? <SeasonOpeningCard title="Season Opening — Be First on the Board" breed={breed} /> : null}

      {horsesBoardEmpty ? (
        <EmptyStandingsCard
          title="No horses on the board yet"
          body="This view has no Challenge standings yet. Nominate a horse or enroll a stallion to start the board."
          actions
          breed={breed}
        />
      ) : null}

      {connectionsBoardEmpty ? (
        <EmptyStandingsCard
          title="No horses on the board yet"
          body="This view has no Challenge standings yet. Nominate a horse or enroll a stallion to start the board."
          actions
          breed={breed}
        />
      ) : null}

      {view === "horses" && !seasonEmpty && searching && visibleHorses.length === 0 ? (
        <EmptyStandingsCard title="No matching horses" body="No horse, owner, breeder, stallion, or farm matches that search." />
      ) : null}

      {view === "horses" && !seasonEmpty ? (
        <HorseRows horses={restHorses} tenth={tenth} progressMax={progressMax} onOpen={setOpenHorse} />
      ) : null}

      {view !== "horses" && !seasonEmpty && searching && connectionRows.length === 0 ? (
        <EmptyStandingsCard title="No matching standings" body="No horse, owner, breeder, stallion, or farm matches that search." />
      ) : null}

      {view !== "horses" && !seasonEmpty && unfilteredConnections.length > 0 ? <ConnectionRows rows={connectionRest} /> : null}

      {view === "horses" && barn ? (
        <div className="sq-barn-wrap">
          <button
            type="button"
            className="sq-barn"
            onClick={() => {
              if (barn.division !== division) setParam("division", barn.division);
              if (barn.horseId) setOpenHorse(barn.horseId);
            }}
          >
            <span className="sq-barn-kicker">My Barn</span>
            <span className="sq-barn-name">{barn.horseName}</span>
            <HorsePedigreeLine horse={barn} />
            <span className="sq-barn-meta">
              {barn.rank ? ordinal(barn.rank) : "Unranked"} · {pointsLabel(barn.totalPoints)} pts
              {(barn.pointsNeededForTop10 ?? 0) > 0
                ? ` · ${pointsLabel(barn.pointsNeededForTop10 ?? 0)} pts to Top 10`
                : " · In the Top 10"}
            </span>
          </button>
          <div className="sq-barn-links">
            <Link to={challengePagePath("/challenge/nominate", breed)}>Nominate</Link>
            <Link to={challengePagePath("/challenge/payouts", breed)}>Payouts</Link>
          </div>
        </div>
      ) : null}

      {openHorse && (pool || yearPool) ? (
        <Suspense fallback={null}>
          <HorseChallengeDrawer
            horseId={openHorse}
            quarter={period}
            division={boards.find((item) => item.horses.some((horse) => horse.horseId === openHorse))?.division ?? "2YO_CG"}
            fallback={board?.horses.find((horse) => horse.horseId === openHorse) ?? nationwideHorses.find((horse) => horse.horseId === openHorse) ?? null}
            onClose={() => setOpenHorse(null)}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
