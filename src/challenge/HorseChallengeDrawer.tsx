import { useEffect, useState } from "react";
import Modal from "../components/Modal";
import DialogHead from "../components/ui/DialogHead";
import { fetchHorseProfile, isAbortError } from "./api";
import { money, ordinal, pointsLabel, shortDate } from "./format";
import SilkDot from "./SilkDot";
import type { HorseChallengeProfile } from "./types";
import { DIVISION_LABELS } from "./types";

function statusLabel(profile: HorseChallengeProfile): { text: string; tone: "ok" | "warn" | "bad" } {
  if (!profile.qtr_sustaining_paid) return { text: "Pending Sustaining Fee", tone: "warn" };
  if (profile.nomination_status === "eligible") return { text: "Eligible", tone: "ok" };
  if (profile.nomination_status === "late_buy_in") return { text: "Late buy-in", tone: "ok" };
  if (profile.nomination_status === "pending_reg") return { text: "Pending registration", tone: "warn" };
  return { text: "Lapsed", tone: "bad" };
}

export default function HorseChallengeDrawer({
  horseId,
  quarter,
  onClose,
}: {
  horseId: string;
  quarter: string;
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
    fetchHorseProfile(horseId, quarter, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setProfile(next);
      })
      .catch((reason) => {
        if (isAbortError(reason, controller.signal)) return;
        setError(reason instanceof Error ? reason.message : "This horse profile could not be opened.");
      });
    return () => controller.abort();
  }, [horseId, quarter]);

  const status = profile ? statusLabel(profile) : null;
  const chartRace = profile?.races.find((race) => race.id === chartRaceId) ?? null;
  const replayRace = profile?.races.find((race) => race.id === replayRaceId) ?? null;

  return (
    <Modal label={profile ? `${profile.name} challenge profile` : "Horse challenge profile"} className="sq-drawer-modal" onClose={onClose}>
      <div className="sq-drawer">
        <DialogHead
          kicker="Supreme Q Racing Challenge"
          title={profile?.name ?? "Horse profile"}
          onClose={onClose}
          closeLabel="Close horse profile"
        />
        {error ? <p className="sq-drawer-error">{error}</p> : null}
        {!profile && !error ? <p className="sq-drawer-loading">Loading quarter race log…</p> : null}
        {profile ? (
          <>
            <div className="sq-drawer-hero">
              <div className="sq-avatar sq-avatar-lg" aria-hidden="true">
                {profile.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join("")}
              </div>
              <div>
                <p className="sq-drawer-line">
                  {profile.sire} × {profile.dam}
                </p>
                <p className="sq-drawer-meta">
                  <SilkDot silk={profile.silk} size={16} />
                  {DIVISION_LABELS[profile.division]}
                  {profile.rank ? ` · ${ordinal(profile.rank)}` : ""}
                  {` · ${pointsLabel(profile.total_points)} pts`}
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
                <strong className="sq-emerald">{profile.projected_payout ? money(profile.projected_payout) : "—"}</strong>
              </div>
            </div>
            <h3 className="sq-drawer-h">Quarter race log</h3>
            <ol className="sq-race-log">
              {profile.races.map((race) => (
                <li key={race.id} className={race.counted ? "" : "is-uncounted"}>
                  <div className="sq-race-top">
                    <strong>
                      {shortDate(race.race_date)} · {race.track_name}
                    </strong>
                    <span>
                      {ordinal(race.finish_position)} of {race.field_size} · {race.race_class}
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
                    {race.speed_index != null ? <span className="sq-speed">Speed {race.speed_index}</span> : null}
                  </div>
                </li>
              ))}
            </ol>
            {chartRace ? (
              <div className="sq-placeholder" role="region" aria-label="Chart PDF viewer">
                <p className="sq-placeholder-kicker">Chart PDF</p>
                <p>
                  Official chart for {chartRace.track_name} on {shortDate(chartRace.race_date)}. The in-app viewer will open the Equibase
                  chart when the nightly sync is connected.
                </p>
                {chartRace.chart_pdf_url ? (
                  <a href={chartRace.chart_pdf_url} target="_blank" rel="noreferrer">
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
                  Replay for {replayRace.track_name} on {shortDate(replayRace.race_date)}. The player will use the stored HLS stream
                  when Stayblz TV has the race.
                </p>
                {replayRace.replay_url ? (
                  <a href={replayRace.replay_url} target="_blank" rel="noreferrer">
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
