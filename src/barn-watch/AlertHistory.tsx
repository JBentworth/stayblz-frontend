import { useEffect, useState } from "react";
import { API_BASE, ApiError } from "../api";
import { listWatchEvents, listWatchTraining, resetWatchTraining, sendWatchFeedback } from "./api";
import { formatBarnTime, severityLabel } from "./parse";
import WatchSheet from "./WatchSheet";
import type { BarnCamera, FalseAlarmReason, WatchEvent, WatchFeedback } from "./types";

const FALSE_ALARM_REASONS: { id: Exclude<FalseAlarmReason, "">; label: string }[] = [
  { id: "chores", label: "Barn chores / turnout / walker" },
  { id: "person", label: "Person in stall" },
  { id: "animal", label: "Other horse / animal" },
  { id: "lighting", label: "Lighting / camera" },
  { id: "other", label: "Other" },
];

export default function AlertHistory({
  barnId,
  camera,
  canTrain,
  isOwner,
  onClose,
}: {
  barnId: string;
  camera: BarnCamera;
  canTrain: boolean;
  isOwner: boolean;
  onClose: () => void;
}) {
  const [events, setEvents] = useState<WatchEvent[]>([]);
  const [learned, setLearned] = useState("");
  const [reasonFor, setReasonFor] = useState("");
  const [error, setError] = useState("");
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void listWatchEvents(barnId, controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return;
        setEvents(rows.filter((row) => !row.cameraId || row.cameraId === camera.id || row.cameraName === camera.name));
      })
      .catch((caught) => {
        if (!controller.signal.aborted) setError(caught instanceof ApiError ? caught.message : "Alert history could not be loaded.");
      });
    if (isOwner) {
      void listWatchTraining(barnId, controller.signal)
        .then((rows) => {
          if (controller.signal.aborted) return;
          setLearned(rows.find((row) => row.cameraId === camera.id)?.learned ?? "");
        })
        .catch(() => undefined);
    }
    return () => controller.abort();
  }, [barnId, camera.id, camera.name, isOwner]);

  const mark = async (event: WatchEvent, label: Exclude<WatchFeedback, "">, reason?: Exclude<FalseAlarmReason, "">) => {
    try {
      const saved = await sendWatchFeedback(barnId, event.id, label, undefined, reason);
      setEvents((rows) =>
        rows.map((row) =>
          row.id === event.id ? { ...row, feedback: saved?.label ?? label, feedbackReason: saved?.reason || reason || "" } : row,
        ),
      );
      setReasonFor("");
      if (saved?.learned) setLearned(saved.learned);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Feedback could not be saved.");
    }
  };

  const reset = async () => {
    setResetting(true);
    setError("");
    try {
      const saved = await resetWatchTraining(barnId, camera.id);
      setLearned(saved?.learned || `No training changes on ${camera.name} yet.`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Training could not be reset.");
    } finally {
      setResetting(false);
    }
  };

  return (
    <WatchSheet kicker="Barn Watch" title={`Alert history · ${camera.name}`} onClose={onClose} testId="barn-watch-history">
      <p className="bw-muted">Mark what you see. Only repeated barn-chore false alarms can make restlessness less sensitive, and only in that half hour. Down, up-and-down, and no-video alerts stay the same.</p>
      {isOwner && learned ? (
        <div className="bw-learned">
          <p className="bw-kicker">What Barn Watch learned</p>
          <p>{learned}</p>
          <button type="button" className="bw-btn-quiet" disabled={resetting} onClick={() => void reset()}>
            {resetting ? "Resetting…" : "Reset training"}
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}
      {events.length === 0 ? <p className="bw-muted">No alerts for this camera yet.</p> : null}
      <ul className="bw-history">
        {events.map((event) => {
          const shot = event.snapshotPath || event.snapshotUrl;
          const when = formatBarnTime(event.at || event.createdAt, event.timezone);
          return (
            <li key={event.id} className="bw-alert-card">
              {shot ? <img src={`${API_BASE}${shot}`} alt={`Snapshot for ${event.message}`} /> : <div className="bw-preview">No snapshot</div>}
              <div className="bw-alert-copy">
                <strong>{event.message}</strong>
                <span className="bw-muted">
                  {when}
                  {when ? " · " : ""}
                  {severityLabel(event.severity)}
                </span>
                {event.clipUrl ? (
                  <a className="bw-btn-quiet" href={event.clipUrl} target="_blank" rel="noreferrer">
                    Open clip
                  </a>
                ) : null}
                {event.feedback ? (
                  <span className="bw-muted">
                    {event.feedback === "real" ? "Marked real" : event.feedback === "missed" ? "Marked missed" : "Marked false alarm"}
                    {event.feedbackReason ? ` · ${FALSE_ALARM_REASONS.find((row) => row.id === event.feedbackReason)?.label ?? event.feedbackReason}` : ""}
                  </span>
                ) : null}
                {canTrain && !event.feedback ? (
                  <div className="bw-actions">
                    <button type="button" className="bw-btn" onClick={() => void mark(event, "real")}>
                      Real
                    </button>
                    <button
                      type="button"
                      className="bw-btn-quiet"
                      onClick={() => setReasonFor((current) => (current === event.id ? "" : event.id))}
                    >
                      False alarm
                    </button>
                    <button type="button" className="bw-btn-quiet" onClick={() => void mark(event, "missed")}>
                      Missed
                    </button>
                  </div>
                ) : null}
                {canTrain && !event.feedback && reasonFor === event.id ? (
                  <div className="bw-reasons" role="group" aria-label="False alarm reason">
                    {FALSE_ALARM_REASONS.map((reason) => (
                      <button
                        key={reason.id}
                        type="button"
                        className="bw-btn-quiet"
                        onClick={() => void mark(event, "false_alarm", reason.id)}
                      >
                        {reason.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </WatchSheet>
  );
}
