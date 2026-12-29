import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { fmtDayOrDate } from "../appTime";
import Modal from "../components/Modal";
import { isMissingRoute } from "./api";
import { loadTrainerCard, startTrainerChat } from "./trainerChat";
import {
  claimRequestText,
  moneyLine,
  shareOrCopyClaimRequest,
  trainerStatLine,
  type ClaimRequestHorse,
  type StayblzTrainerMatch,
  type TrainerCardPayload,
  type TrainerStatBlock,
} from "./trainerCardRules";

function StatGrid({ label, stats }: { label: string; stats: TrainerStatBlock | null }) {
  if (!stats) return null;
  const line = trainerStatLine(stats);
  return (
    <section className="cg-trainer-stats" aria-label={label}>
      <p className="cg-micro">{label}</p>
      {stats.starts > 0 || stats.claimingStarts > 0 ? (
        <dl>
          <div><dt>Starts</dt><dd>{stats.starts}</dd></div>
          <div><dt>Wins</dt><dd>{stats.wins}</dd></div>
          <div><dt>Win %</dt><dd>{stats.winPct == null ? "—" : `${Math.round(stats.winPct)}%`}</dd></div>
          <div><dt>ITM %</dt><dd>{stats.itmPct == null ? "—" : `${Math.round(stats.itmPct)}%`}</dd></div>
          <div><dt>Claiming</dt><dd>{stats.claimingStarts}{stats.claimingWins ? ` · ${stats.claimingWins} won` : ""}</dd></div>
          <div><dt>Class drop</dt><dd>{stats.classDropStarts}</dd></div>
        </dl>
      ) : (
        <p className="cg-trainer-empty">{line || "No stored starts at this track yet."}</p>
      )}
    </section>
  );
}

export default function TrainerCard({
  trainer,
  track,
  horse,
  fallbackStats = null,
  fallbackStayblz = null,
  onClose,
  onNeedTrainer,
}: {
  trainer: string;
  track: string;
  horse: ClaimRequestHorse;
  fallbackStats?: TrainerStatBlock | null;
  fallbackStayblz?: StayblzTrainerMatch | null;
  onClose: () => void;
  onNeedTrainer?: () => void;
}) {
  const navigate = useNavigate();
  const [card, setCard] = useState<TrainerCardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [shareNote, setShareNote] = useState("");
  const [messaging, setMessaging] = useState(false);
  const request = claimRequestText(horse, trainer);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    loadTrainerCard(trainer, track, controller.signal)
      .then((payload) => {
        if (controller.signal.aborted) return;
        setCard(payload);
        if (!payload) setError("Trainer details aren't on this server yet.");
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        if (isMissingRoute(reason)) {
          setCard(null);
          setError("Trainer details aren't on this server yet.");
          return;
        }
        setError(reason instanceof Error ? reason.message : "This trainer card could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [trainer, track]);

  const stayblz = card?.stayblz ?? fallbackStayblz;
  const trackStats = card?.trackStats ?? fallbackStats;
  const overall = card?.overallStats ?? null;
  const showOverall = Boolean(overall && (overall.starts !== (trackStats?.starts ?? -1) || overall.wins !== (trackStats?.wins ?? -1)));
  const canMessage = Boolean(stayblz?.matched && stayblz.canMessage);
  const pool = (card?.poolHorses ?? []).filter((row) => row.horseName.toLowerCase() !== horse.horseName.toLowerCase());
  const place = card?.matchedTrack || card?.track || track;

  async function share() {
    const result = await shareOrCopyClaimRequest(request);
    if (result === "copied") setShareNote("Claim request copied");
    else if (result === "shared") setShareNote("Claim request shared");
    else setShareNote("Couldn't copy that claim request.");
  }

  async function message() {
    if (!stayblz || messaging) return;
    setMessaging(true);
    setError("");
    try {
      const chatId = await startTrainerChat(stayblz, request);
      onClose();
      navigate(`/messages/${encodeURIComponent(chatId)}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "A chat couldn't be started.");
    } finally {
      setMessaging(false);
    }
  }

  return (
    <Modal onClose={onClose} label={`${trainer} trainer card`} className="gx-layer gx-glass cg-trainer-modal">
      <div className="cg-trainer-card">
        <header className="cg-trainer-card-head">
          <div>
            <p className="cg-micro">Trainer</p>
            <h2>{card?.trainer || trainer}</h2>
            <p className="cg-trainer-card-track">{place}</p>
          </div>
          <button type="button" className="cg-quiet-link" onClick={onClose}>Close</button>
        </header>
        {loading ? <p className="cg-trainer-empty">Loading trainer card…</p> : null}
        {error ? <p className="cg-alert" role="alert">{error}</p> : null}
        <StatGrid label={`At ${place}`} stats={trackStats} />
        {showOverall && overall ? (
          <p className="cg-trainer-overall">Overall · {trainerStatLine(overall)}</p>
        ) : null}
        {pool.length ? (
          <section className="cg-trainer-pool" aria-label="Other horses in this week's Claim Game pool">
            <p className="cg-micro">Also in this week's pool</p>
            <ul>
              {pool.map((row) => {
                const href = row.profilePath || (row.id ? `/h/${encodeURIComponent(row.id)}` : "");
                const when = [row.track, row.raceNumber ? `Race ${row.raceNumber}` : "", row.raceDate ? fmtDayOrDate(row.raceDate) : "", moneyLine(row.claimingPrice)]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <li key={row.id || row.horseName}>
                    {href ? <Link to={href} onClick={onClose}>{row.horseName}</Link> : <span>{row.horseName}</span>}
                    {when ? <span>{when}</span> : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
        <section className="cg-trainer-reach" aria-label="Reach out to drop a claim">
          <p className="cg-micro">Reach out to drop a claim</p>
          <p className="cg-trainer-request">{request}</p>
          {canMessage ? (
            <button type="button" className="cg-trainer-message" disabled={messaging} onClick={() => void message()}>
              {messaging ? "Opening chat…" : "Message on Stayblz"}
            </button>
          ) : stayblz?.matched ? (
            <p className="cg-trainer-empty">This trainer is on Stayblz. Messaging isn't available from this account.</p>
          ) : (
            <p className="cg-trainer-empty">This trainer isn't on Stayblz yet. Copy the claim request and text or call them.</p>
          )}
          <button type="button" className="cg-trainer-share" onClick={() => void share()}>
            Share / Copy Claim Request
          </button>
          {shareNote ? <p className="cg-trainer-copied" role="status">{shareNote}</p> : null}
          {onNeedTrainer && place ? (
            <button
              type="button"
              className="cg-quiet-link cg-trainer-directory"
              onClick={() => {
                onClose();
                onNeedTrainer();
              }}
            >
              Need a trainer at {place} to drop this claim?
            </button>
          ) : null}
        </section>
      </div>
    </Modal>
  );
}
