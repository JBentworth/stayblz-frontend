import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fetchActiveQuarter, fetchMyBarn, fetchPeriodBoards, fetchPoolSummary, fetchYearPoolSummary, flattenBoards, isAbortError } from "./api";
import { challengeUsesMock } from "./config";
import { money, ordinal, pointsLabel, shortDate } from "./format";
import HorseChallengeDrawer from "./HorseChallengeDrawer";
import { countdownParts, currentQuarterId, fullYearTabLabel, periodLabel, quarterCloseDate, resolveActiveQuarter, seasonQuarterIds } from "./quarter";
import SilkDot from "./SilkDot";
import { silkFor } from "./silk";
import { stallionSlotFillPct } from "./stallionCap";
import { industrySplit, rollupFarms, rollupOwners, rollupStallions } from "./standings";
import type {
  BarnDivisionStanding,
  ChallengeDivision,
  ChallengeView,
  ConnectionStanding,
  LeaderboardHorse,
  LeaderboardResponse,
  MyBarnResponse,
  PoolSummary,
  YearPoolSummary,
} from "./types";
import { CHALLENGE_DIVISIONS, CHALLENGE_VIEWS, DIVISION_LABELS, VIEW_LABELS, YTD_PERIOD, isChallengeDivision, isChallengeView, isYtdPeriod } from "./types";
import { useCountUp } from "./useCountUp";
import "./challenge.css";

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
  return `${owner} · ${horse.sireName} / ${farm} · ${breeder}`;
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
      <span className="sq-podium-place">{ordinal(place)}</span>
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
      </span>
      <span className="sq-podium-line">
        {horse.sireName} × {horse.damName}
      </span>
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

function EmptyStandingsCard({
  title,
  body,
  nominate = false,
}: {
  title: string;
  body: string;
  nominate?: boolean;
}) {
  return (
    <section className="sq-empty" aria-label={title}>
      <h2>{title}</h2>
      <p>{body}</p>
      {nominate ? (
        <Link className="sq-primary" to="/challenge/nominate">
          Nominate a horse
        </Link>
      ) : null}
    </section>
  );
}

function ConnectionRows({ rows, emptyTitle, empty }: { rows: ConnectionStanding[]; emptyTitle: string; empty: string }) {
  if (!rows.length) return <EmptyStandingsCard title={emptyTitle} body={empty} />;
  return (
    <ol className="sq-rows">
      {rows.map((row) => (
        <li key={row.id}>
          <div className="sq-row sq-row-static">
            <span className="sq-rank">
              <strong>{row.rank}</strong>
            </span>
            <span className="sq-row-main">
              <span className="sq-row-name">{row.name}</span>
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

export default function LeaderboardPage() {
  const [activeQuarter, setActiveQuarter] = useState<string | null>(null);
  const quarterOptions = activeQuarter ? seasonQuarterIds(activeQuarter) : [];
  const fullYearLabel = activeQuarter ? fullYearTabLabel(activeQuarter) : "Full Year";
  const [params, setParams] = useSearchParams();
  const divisionParam = params.get("division");
  const division: ChallengeDivision = isChallengeDivision(divisionParam) ? divisionParam : "2YO_CG";
  const view: ChallengeView = isChallengeView(params.get("view")) ? (params.get("view") as ChallengeView) : "horses";
  const period = parsePeriod(params.get("period"));
  const [pool, setPool] = useState<PoolSummary | null>(null);
  const [yearPool, setYearPool] = useState<YearPoolSummary | null>(null);
  const [boards, setBoards] = useState<LeaderboardResponse[]>([]);
  const [barnBoard, setBarnBoard] = useState<MyBarnResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [openHorse, setOpenHorse] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError("");
      try {
        const nextActive = await fetchActiveQuarter(signal);
        if (signal?.aborted) return;
        setActiveQuarter(nextActive);
        const [nextPool, nextYear, nextBoards] = await Promise.all([
          fetchPoolSummary(signal, isYtdPeriod(period) ? nextActive : period),
          fetchYearPoolSummary(signal, period),
          fetchPeriodBoards(period, signal),
        ]);
        if (signal?.aborted) return;
        setActiveQuarter(resolveActiveQuarter(nextYear.currentQuarter, nextPool.currentQuarter, nextActive));
        setPool(nextPool);
        setYearPool(nextYear);
        setBoards(nextBoards);
        try {
          const nextBarn = await fetchMyBarn(isYtdPeriod(period) ? nextActive : period, signal);
          if (!signal?.aborted) setBarnBoard(nextBarn);
        } catch (barnError) {
          if (isAbortError(barnError, signal)) return;
          setBarnBoard(null);
        }
      } catch (reason) {
        if (isAbortError(reason, signal)) return;
        setActiveQuarter((current) => current ?? currentQuarterId());
        setError(reason instanceof Error ? reason.message : "The Stayblz Racing Challenge dashboard could not be loaded.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [period],
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const ytdValue = useCountUp(yearPool?.ytdBonusPool ?? 0, 1400);
  const quarterValue = useCountUp(yearPool?.currentQuarterBonusPool ?? pool?.bonusPool ?? 0, 1200);
  const paidValue = useCountUp((yearPool?.ytdPaidBack ?? 0) + (yearPool?.ytdProjectedBack ?? 0), 1200);
  const closeAt = pool ? quarterCloseDate(pool.quarter) : yearPool ? quarterCloseDate(yearPool.currentQuarter) : null;
  const clock = closeAt ? countdownParts(closeAt, new Date(now)) : null;
  const board = boards.find((item) => item.division === division) ?? null;
  const nationwideHorses = useMemo(() => flattenBoards(boards), [boards]);
  const owners = useMemo(() => rollupOwners(nationwideHorses), [nationwideHorses]);
  const stallions = useMemo(() => rollupStallions(nationwideHorses), [nationwideHorses]);
  const farms = useMemo(() => rollupFarms(nationwideHorses), [nationwideHorses]);
  const podium = board?.horses.slice(0, 3) ?? [];
  const rest = board?.horses.slice(3) ?? [];
  const tenth = board?.horses[9];
  const split = industrySplit(yearPool?.ytdBonusPool ?? 0, {
    owner: yearPool?.ownerPayoutPct ?? 80,
    breeder: yearPool?.breederPayoutPct ?? 10,
    stallion: yearPool?.stallionPayoutPct ?? 10,
    trainer: yearPool?.trainerPayoutPct ?? 0,
    jockey: yearPool?.jockeyPayoutPct ?? 0,
  });

  const setParam = (key: string, value: string) => {
    const copy = new URLSearchParams(params);
    copy.set(key, value);
    setParams(copy, { replace: true });
  };

  const progressMax = useMemo(() => tenth?.totalPoints || 1, [tenth]);
  const barn: BarnDivisionStanding | null = useMemo(() => {
    const inDivision = barnBoard?.divisions.find((row) => row.division === division && row.horseId && row.horseName && row.rank != null);
    if (inDivision) return inDivision;
    if (barnBoard?.top?.horseId && barnBoard.top.horseName && barnBoard.top.rank != null) return barnBoard.top;
    return null;
  }, [barnBoard, division]);

  return (
    <div className="sq-page">
      <header className="sq-hero">
        <p className="sq-kicker">Stayblz Racing Challenge</p>
        <h1>Nationwide year-long challenge</h1>
        <p className="sq-lede">
          A United States board that follows Stayblz race results through the year and puts the prize pool back to owners, stallion
          owners and farms, breeders, trainers, and jockeys.
        </p>
        <p className="sq-live-status">Standings update automatically from Stayblz race results throughout the year.</p>
        {challengeUsesMock() ? <p className="sq-mock-pill">Mock live data</p> : null}
        <nav className="sq-subnav" aria-label="Challenge pages">
          <Link to="/challenge">Leaderboard</Link>
          <Link to="/challenge/nominate">Nominate</Link>
          <Link to="/challenge/payouts">Payout ledger</Link>
        </nav>
        <div className="sq-hero-grid sq-hero-grid-year">
          <div className="sq-pool-card">
            <p className="sq-pool-label">Year-to-date running pool</p>
            <p className="sq-pool-value" aria-live="polite">
              {money(ytdValue)}
            </p>
            <p className="sq-pool-sub">
              {yearPool
                ? `${money(yearPool.ytdGrossInflows)} gross inflows across ${yearPool.quartersIncluded.length} ${yearPool.quartersIncluded.length === 1 ? "quarter" : "quarters"}`
                : "Loading pool…"}
            </p>
          </div>
          <div className="sq-pool-card">
            <p className="sq-pool-label">{yearPool ? `${yearPool.pursePoolSplit}% Quarterly Bonus Pool` : "70% Quarterly Bonus Pool"}</p>
            <p className="sq-pool-value sq-pool-value-quarter" aria-live="polite">
              {money(quarterValue)}
            </p>
            <p className="sq-pool-sub">
              {yearPool
                ? `${periodLabel(yearPool.currentQuarter)} · ${money(yearPool.currentQuarterGrossInflows)} gross · ${money(yearPool.currentQuarterAdminReserve)} Stayblz reserve`
                : "Loading current quarter…"}
            </p>
          </div>
          <div className="sq-count-card">
            <p className="sq-pool-label">Going back to the industry</p>
            <p className="sq-count-value">{money(paidValue)}</p>
            <p className="sq-pool-sub">
              {yearPool ? `${money(yearPool.ytdPaidBack)} paid · ${money(yearPool.ytdProjectedBack)} projected this quarter` : ""}
            </p>
          </div>
          <div className="sq-count-card">
            <p className="sq-pool-label">Active nominated horses</p>
            <p className="sq-count-value">{yearPool ? yearPool.activeNominatedHorses : "—"}</p>
            <p className="sq-pool-sub">
              {yearPool ? `${yearPool.activeStallionSlots} / ${yearPool.maxStallionSlots} stallion slots filled` : ""}
            </p>
            {yearPool ? (
              <div className="sq-gap sq-slot-bar" aria-hidden="true">
                <span className="sq-gap-bar" style={{ width: `${stallionSlotFillPct(yearPool.activeStallionSlots, yearPool.maxStallionSlots)}%` }} />
              </div>
            ) : null}
          </div>
        </div>
        <div className="sq-industry" aria-label="Prize pool support for industry participants">
          <p className="sq-pool-label">Investment support this year</p>
          <ul>
            <li>
              <span>Owners</span>
              <strong>{money(split.owner)}</strong>
            </li>
            <li>
              <span>Stallion owners / farms</span>
              <strong>{money(split.stallion)}</strong>
            </li>
            <li>
              <span>Breeders</span>
              <strong>{money(split.breeder)}</strong>
            </li>
            <li>
              <span>Trainers</span>
              <strong>{split.trainer > 0 ? money(split.trainer) : "Listed on results"}</strong>
            </li>
            <li>
              <span>Jockeys</span>
              <strong>{split.jockey > 0 ? money(split.jockey) : "Listed on results"}</strong>
            </li>
          </ul>
        </div>
        <p className="sq-pool-sub sq-clock-line">
          Quarter close · {yearPool ? periodLabel(yearPool.currentQuarter) : "—"}
          {clock ? ` · ${clock.days}d ${String(clock.hours).padStart(2, "0")}h ${String(clock.minutes).padStart(2, "0")}m` : ""}
          {yearPool ? ` · ${yearPool.daysRemaining} days remaining` : ""}
        </p>
      </header>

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

      {view === "horses" ? (
        <div className="sq-tabs" role="tablist" aria-label="Challenge divisions">
          {CHALLENGE_DIVISIONS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={division === id}
              className={`sq-tab${division === id ? " is-on" : ""}`}
              onClick={() => setParam("division", id)}
            >
              {DIVISION_LABELS[id]}
            </button>
          ))}
        </div>
      ) : null}

      {error ? (
        <div className="sq-error">
          <p>{error}</p>
          <button type="button" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : null}

      {loading && !boards.length ? <p className="sq-loading">Loading the {periodLabel(period)} standings…</p> : null}

      {view === "horses" && podium.length === 3 ? (
        <section className="sq-podium" aria-label="Division podium">
          <PodiumCard horse={podium[1]} place={2} period={period} onOpen={setOpenHorse} />
          <PodiumCard horse={podium[0]} place={1} period={period} onOpen={setOpenHorse} />
          <PodiumCard horse={podium[2]} place={3} period={period} onOpen={setOpenHorse} />
        </section>
      ) : null}

      {view === "horses" && !loading && !error && (board?.horses.length ?? 0) === 0 ? (
        <EmptyStandingsCard
          title="No horses nominated yet"
          body="This Challenge board is waiting for the first nominated horses. Nominate a horse to start the season standings."
          nominate
        />
      ) : null}

      {view === "horses" && rest.length ? (
        <ol className="sq-rows" start={4}>
          {rest.map((horse) => {
            const gap = tenth ? Math.max(0, tenth.totalPoints - horse.totalPoints) : 0;
            const width = Math.min(100, (horse.totalPoints / progressMax) * 100);
            return (
              <li key={horse.horseId}>
                <button type="button" className="sq-row" onClick={() => setOpenHorse(horse.horseId)}>
                  <span className="sq-rank">
                    <strong>{horse.rank}</strong>
                    <RankDelta delta={horse.rankDelta} />
                  </span>
                  <span className="sq-row-main">
                    <span className="sq-row-name">
                      <SilkDot silk={silkFor(horse.horseId)} />
                      {horse.horseName}
                    </span>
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
      ) : null}

      {view === "owners" ? (
        <ConnectionRows rows={owners} emptyTitle="No owner standings yet" empty="No owner standings are available for this period." />
      ) : null}
      {view === "stallions" ? (
        <ConnectionRows rows={stallions} emptyTitle="No stallion standings yet" empty="No stallion standings are available for this period." />
      ) : null}
      {view === "farms" ? (
        <ConnectionRows rows={farms} emptyTitle="No stallion farm standings yet" empty="No stallion farm standings are available for this period." />
      ) : null}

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
            <span className="sq-barn-meta">
              {barn.rank ? ordinal(barn.rank) : "Unranked"} · {pointsLabel(barn.totalPoints)} pts
              {(barn.pointsNeededForTop10 ?? 0) > 0
                ? ` · ${pointsLabel(barn.pointsNeededForTop10 ?? 0)} pts to Top 10`
                : " · In the Top 10"}
            </span>
          </button>
          <div className="sq-barn-links">
            <Link to="/challenge/nominate">Nominate</Link>
            <Link to="/challenge/payouts">Payouts</Link>
          </div>
        </div>
      ) : null}

      {openHorse && (pool || yearPool) ? (
        <HorseChallengeDrawer
          horseId={openHorse}
          quarter={period}
          division={division}
          fallback={board?.horses.find((horse) => horse.horseId === openHorse) ?? nationwideHorses.find((horse) => horse.horseId === openHorse) ?? null}
          onClose={() => setOpenHorse(null)}
        />
      ) : null}
    </div>
  );
}
