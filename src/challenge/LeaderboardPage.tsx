import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { fetchLeaderboard, fetchPoolSummary, isAbortError } from "./api";
import { challengeUsesMock } from "./config";
import { money, ordinal, pointsLabel, shortDate } from "./format";
import HorseChallengeDrawer from "./HorseChallengeDrawer";
import { countdownParts } from "./quarter";
import SilkDot from "./SilkDot";
import type { ChallengeDivision, LeaderboardHorse, LeaderboardResponse, PoolSummary } from "./types";
import { CHALLENGE_DIVISIONS, DIVISION_LABELS, isChallengeDivision } from "./types";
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

function PodiumCard({
  horse,
  place,
  onOpen,
}: {
  horse: LeaderboardHorse;
  place: 1 | 2 | 3;
  onOpen: (id: string) => void;
}) {
  const payout = useCountUp(horse.projected_payout, 900);
  const tone = place === 1 ? "gold" : place === 2 ? "silver" : "bronze";
  return (
    <button type="button" className={`sq-podium-card is-${tone}`} onClick={() => onOpen(horse.horse_id)}>
      <span className="sq-podium-place">{ordinal(place)}</span>
      <span className="sq-avatar" aria-hidden="true">
        {horse.name
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0])
          .join("")}
      </span>
      <span className="sq-podium-name">
        <SilkDot silk={horse.silk} />
        {horse.name}
      </span>
      <span className="sq-podium-line">
        {horse.sire} × {horse.dam}
      </span>
      {horse.last_win_track ? <span className="sq-track-badge">{horse.last_win_track}</span> : null}
      <span className="sq-podium-points">{pointsLabel(horse.total_points)} pts</span>
      <span className="sq-podium-pay">
        Projected Quarterly Payout
        <strong>{money(payout)}</strong>
      </span>
      <RankDelta delta={horse.rank_delta} />
    </button>
  );
}

export default function LeaderboardPage() {
  const [params, setParams] = useSearchParams();
  const divisionParam = params.get("division");
  const division: ChallengeDivision = isChallengeDivision(divisionParam) ? divisionParam : "2YO_CG";
  const [pool, setPool] = useState<PoolSummary | null>(null);
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [openHorse, setOpenHorse] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError("");
      try {
        const [nextPool, nextBoard] = await Promise.all([fetchPoolSummary(signal), fetchLeaderboard(division, undefined, signal)]);
        if (signal?.aborted) return;
        setPool(nextPool);
        setBoard(nextBoard);
      } catch (reason) {
        if (isAbortError(reason, signal)) return;
        setError(reason instanceof Error ? reason.message : "The Supreme Q leaderboard could not be loaded.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [division],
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

  const poolValue = useCountUp(pool?.bonus_pool ?? 0, 1400);
  const closeAt = pool ? new Date(pool.quarter_closes_at) : null;
  const clock = closeAt ? countdownParts(closeAt, new Date(now)) : null;
  const podium = board?.horses.slice(0, 3) ?? [];
  const rest = board?.horses.slice(3) ?? [];
  const tenth = board?.horses[9];
  const barn = board?.my_barn ?? null;

  const setDivision = (next: ChallengeDivision) => {
    const copy = new URLSearchParams(params);
    copy.set("division", next);
    setParams(copy, { replace: true });
  };

  const progressMax = useMemo(() => tenth?.total_points || 1, [tenth]);

  return (
    <div className="sq-page">
      <header className="sq-hero">
        <p className="sq-kicker">Supreme Q Racing Challenge</p>
        <h1>Nationwide Quarter Horse leaderboard</h1>
        <p className="sq-lede">
          Quarterly bonus awards from sanctioned U.S. tracks. Points count when a horse is eligible and the sustaining fee is paid.
        </p>
        {challengeUsesMock() ? <p className="sq-mock-pill">Mock live data</p> : null}
        <div className="sq-hero-grid">
          <div className="sq-pool-card">
            <p className="sq-pool-label">70% Quarterly Bonus Pool</p>
            <p className="sq-pool-value" aria-live="polite">
              {money(poolValue)}
            </p>
            <p className="sq-pool-sub">
              {pool ? `${money(pool.gross_inflows)} gross · ${money(pool.admin_reserve)} Stayblz reserve` : "Loading pool…"}
            </p>
          </div>
          <div className="sq-count-card">
            <p className="sq-pool-label">Quarter close · {pool?.quarter_label ?? "—"}</p>
            <p className="sq-count-value">
              {clock ? `${clock.days}d ${String(clock.hours).padStart(2, "0")}h ${String(clock.minutes).padStart(2, "0")}m` : "—"}
            </p>
            <p className="sq-pool-sub">
              {pool && clock ? `${clock.days} days remaining · ${pool.active_stallion_slots} / ${pool.max_stallion_slots} stallion slots` : ""}
            </p>
          </div>
        </div>
      </header>

      <div className="sq-tabs" role="tablist" aria-label="Challenge divisions">
        {CHALLENGE_DIVISIONS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={division === id}
            className={`sq-tab${division === id ? " is-on" : ""}`}
            onClick={() => setDivision(id)}
          >
            {DIVISION_LABELS[id]}
          </button>
        ))}
      </div>

      {error ? (
        <div className="sq-error">
          <p>{error}</p>
          <button type="button" onClick={() => void load()}>
            Try again
          </button>
        </div>
      ) : null}

      {loading && !board ? <p className="sq-loading">Loading the {DIVISION_LABELS[division]} board…</p> : null}

      {podium.length === 3 ? (
        <section className="sq-podium" aria-label="Division podium">
          <PodiumCard horse={podium[1]} place={2} onOpen={setOpenHorse} />
          <PodiumCard horse={podium[0]} place={1} onOpen={setOpenHorse} />
          <PodiumCard horse={podium[2]} place={3} onOpen={setOpenHorse} />
        </section>
      ) : null}

      {rest.length ? (
        <ol className="sq-rows" start={4}>
          {rest.map((horse) => {
            const gap = tenth ? Math.max(0, tenth.total_points - horse.total_points) : 0;
            const width = Math.min(100, (horse.total_points / progressMax) * 100);
            return (
              <li key={horse.horse_id}>
                <button type="button" className="sq-row" onClick={() => setOpenHorse(horse.horse_id)}>
                  <span className="sq-rank">
                    <strong>{horse.rank}</strong>
                    <RankDelta delta={horse.rank_delta} />
                  </span>
                  <span className="sq-row-main">
                    <span className="sq-row-name">
                      <SilkDot silk={horse.silk} />
                      {horse.name}
                    </span>
                    <span className="sq-row-sub">
                      {horse.starts} {horse.starts === 1 ? "start" : "starts"} · {horse.wins} {horse.wins === 1 ? "win" : "wins"}
                      {horse.last_race ? ` · ${horse.last_race.track_name} ${shortDate(horse.last_race.race_date)}` : ""}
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
                        <span>{pointsLabel(horse.points_to_next_tier)} pts to next rank</span>
                      </span>
                    ) : null}
                  </span>
                  <span className="sq-row-score">
                    <strong>{pointsLabel(horse.total_points)}</strong>
                    <span>pts</span>
                    {horse.rank <= 10 && horse.projected_payout > 0 ? (
                      <span className="sq-row-pay">{money(horse.projected_payout)}</span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : null}

      {barn ? (
        <button
          type="button"
          className="sq-barn"
          onClick={() => {
            if (barn.division !== division) setDivision(barn.division);
            setOpenHorse(barn.horse_id);
          }}
        >
          <span className="sq-barn-kicker">My Barn</span>
          <span className="sq-barn-name">{barn.name}</span>
          <span className="sq-barn-meta">
            {ordinal(barn.rank)} · {pointsLabel(barn.total_points)} pts
            {barn.points_needed_for_top_10 > 0 ? ` · ${pointsLabel(barn.points_needed_for_top_10)} pts to Top 10` : " · In the Top 10"}
          </span>
        </button>
      ) : null}

      {openHorse && pool ? <HorseChallengeDrawer horseId={openHorse} quarter={pool.quarter} onClose={() => setOpenHorse(null)} /> : null}
    </div>
  );
}
