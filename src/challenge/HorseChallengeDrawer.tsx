import { useEffect, useState } from "react";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import { fetchHorseProfile, isAbortError } from "./api";
import { money, ordinal, pointsLabel, shortDate } from "./format";
import SilkDot from "./SilkDot";
import { silkFor } from "./silk";
import type { ChallengeDivision, HorseChallengeProfile, LeaderboardHorse } from "./types";
import { DIVISION_LABELS } from "./types";
import HorsePedigreeLine from "../horses/HorsePedigreeLine";

function statusLabel(profile: HorseChallengeProfile): { text: string; tone: "ok" | "warn" | "bad" } {
  if (!profile.nominationFeePaid) return { text: "Pending nomination fee", tone: "warn" };
  if (!profile.qtrSustainingPaid) return { text: "Pending Sustaining Fee", tone: "warn" };
  if (profile.eligible || profile.nominationStatus === "eligible") return { text: "Eligible", tone: "ok" };
  if (profile.nominationStatus === "late_buy_in") return { text: "Late buy-in", tone: "ok" };
  if (profile.nominationStatus === "pending_reg") return { text: "Pending registration", tone: "warn" };
  return { text: "Lapsed", tone: "bad" };
}

function profileFromBoard(horse: LeaderboardHorse, quarter: string, division: ChallengeDivision): HorseChallengeProfile {
  return {
    horseId: horse.horseId,
    horseName: horse.horseName,
    sireName: horse.sireName,
    damName: horse.damName,
    damSire: horse.damSire,
    quarter,
    division,
    rank: horse.rank,
    totalPoints: horse.totalPoints,
    starts: horse.starts,
    wins: horse.wins,
    badges: horse.badges,
    projectedPayout: horse.projectedPayout,
    pointsToNextTier: horse.pointsToNextTier,
    eligible: horse.eligible,
    nominationFeePaid: true,
    qtrSustainingPaid: horse.qtrSustainingPaid,
    nominationStatus: horse.eligible ? "eligible" : horse.qtrSustainingPaid ? "pending_reg" : "eligible",
    races: [],
    ownerName: horse.ownerName,
    breederName: horse.breederName,
    stallionFarmName: horse.stallionFarmName,
  };
}

export default function HorseChallengeDrawer({
  horseId,
  quarter,
  division,
  fallback,
  onClose,
}: {
  horseId: string;
  quarter: string;
  division: ChallengeDivision;
  fallback?: LeaderboardHorse | null;
  onClose: () => void;
}) {
  const [profile, setProfile] = useState<HorseChallengeProfile | null>(null);
  const [error, setError] = useState("");
  const [chartRaceId, setChartRaceId] = useState<string | null>(null);
  const [replayRaceId, setReplayRaceId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setProfile(null);
    setError("");
    setChartRaceId(null);
    setReplayRaceId(null);
    fetchHorseProfile(horseId, quarter, controller.signal, division)
      .then((next) => {
        if (controller.signal.aborted) return;
        if (next) {
          setProfile(next);
          return;
        }
        if (fallback) {
          setProfile(profileFromBoard(fallback, quarter, division));
          return;
        }
        setError("This horse profile could not be opened.");
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        if (fallback) {
          setProfile(profileFromBoard(fallback, quarter, division));
          return;
        }
        setError(reason instanceof Error ? reason.message : "This horse profile could not be opened.");
      });
    return () => controller.abort();
  }, [horseId, quarter, division, fallback]);

  const status = profile ? statusLabel(profile) : null;
  const chartRace = profile?.races.find((race) => race.id === chartRaceId) ?? null;
  const replayRace = profile?.races.find((race) => race.id === replayRaceId) ?? null;

  return (
    <Modal label={profile ? `${profile.horseName} challenge profile` : "Horse challenge profile"} className="sq-drawer-modal gx-layer" onClose={onClose}>
      <div className="sq-drawer">
        <DialogHead
          kicker="Stayblz Racing Challenge"
          title={profile?.horseName ?? "Horse profile"}
          onClose={onClose}
          closeLabel="Close horse profile"
        />
        {error ? <p className="sq-drawer-error">{error}</p> : null}
        {!profile && !error ? <p className="sq-drawer-loading">Loading quarter race log…</p> : null}
        {profile ? (
          <>
            <div className="sq-drawer-hero">
              <div className="sq-avatar sq-avatar-lg" aria-hidden="true">
                {profile.horseName
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join("")}
              </div>
              <div>
                <HorsePedigreeLine horse={profile} wrap />
                <p className="sq-drawer-line">
                  {profile.ownerName || fallback?.ownerName || "Owner not listed"}
                  {` · ${profile.stallionFarmName || fallback?.stallionFarmName || "Farm not listed"}`}
                  {` · ${profile.breederName || fallback?.breederName || "Breeder not listed"}`}
                </p>
                <p className="sq-drawer-meta">
                  <SilkDot silk={silkFor(profile.horseId)} size={16} />
                  {DIVISION_LABELS[profile.division]}
                  {profile.rank ? ` · ${ordinal(profile.rank)}` : ""}
                  {` · ${pointsLabel(profile.totalPoints)} pts`}
                </p>
                {status ? <span className={`sq-status sq-status-${status.tone}`}>{status.text}</span> : null}
              </div>
            </div>
            <div className="sq-drawer-stats">
              <div>
                <span>Starts</span>
                <strong>{profile.starts}</strong>
              </div>
              <div>
                <span>Wins</span>
                <strong>{profile.wins}</strong>
              </div>
              <div>
                <span>Projected payout</span>
                <strong className="sq-emerald">{profile.projectedPayout ? money(profile.projectedPayout) : "—"}</strong>
              </div>
            </div>
            <h3 className="sq-drawer-h">{quarter === "YTD" ? "Year race log" : "Quarter race log"}</h3>
            {profile.races.length ? (
              <ol className="sq-race-log">
                {profile.races.map((race) => (
                  <li key={race.id} className={race.counted ? "" : "is-uncounted"}>
                    <div className="sq-race-top">
                      <strong>
                        {shortDate(race.date)} · {race.trackName}
                      </strong>
                      <span>
                        {ordinal(race.finishPosition)} of {race.fieldSize} · {race.raceClass}
                      </span>
                    </div>
                    <p className="sq-breakdown">{race.breakdown}</p>
                    <div className="sq-race-actions">
                      <button type="button" className="sq-linkish" onClick={() => setChartRaceId(race.id)}>
                        Chart PDF
                      </button>
                      <button type="button" className="sq-linkish" onClick={() => setReplayRaceId(race.id)}>
                        Replay
                      </button>
                      {race.speedIndex != null ? <span className="sq-speed">Speed {race.speedIndex}</span> : null}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="sq-drawer-loading">No quarter starts are on file for this horse.</p>
            )}
            {chartRace ? (
              <div className="sq-placeholder" role="region" aria-label="Chart PDF viewer">
                <p className="sq-placeholder-kicker">Chart PDF</p>
                <p>
                  Official chart for {chartRace.trackName} on {shortDate(chartRace.date)}. The in-app viewer will open the Equibase
                  chart when the nightly sync is connected.
                </p>
                {chartRace.chartPdfUrl ? (
                  <a href={chartRace.chartPdfUrl} target="_blank" rel="noreferrer">
                    Open chart link
                  </a>
                ) : (
                  <p>No chart is on file for this start yet.</p>
                )}
                <button type="button" className="sq-linkish" onClick={() => setChartRaceId(null)}>
                  Close chart
                </button>
              </div>
            ) : null}
            {replayRace ? (
              <div className="sq-placeholder" role="region" aria-label="Race replay">
                <p className="sq-placeholder-kicker">HLS replay</p>
                <p>
                  Replay for {replayRace.trackName} on {shortDate(replayRace.date)}. The player will use the stored HLS stream
                  when Stayblz TV has the race.
                </p>
                {replayRace.replayUrl ? (
                  <a href={replayRace.replayUrl} target="_blank" rel="noreferrer">
                    Open replay link
                  </a>
                ) : (
                  <p>No replay is on file for this start yet.</p>
                )}
                <button type="button" className="sq-linkish" onClick={() => setReplayRaceId(null)}>
                  Close replay
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </Modal>
  );
}
