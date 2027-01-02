import { useEffect, useState } from "react";
import { ApiError } from "../api";
import AlertActionButtons from "./AlertActionButtons";
import AlertSnapshot from "./AlertSnapshot";
import { ackWatchEvent, clearWatchAlerts, listWatchEvents, listWatchTraining, resetWatchTraining, sendAlertAction, sendWatchFeedback } from "./api";
import { actionFeedback, alertControlErrorMessage, clearAllCopy, eventHeading, rollupCopy, suppressedReasonLabel } from "./alertCopy";
import { formatBarnTime, severityLabel } from "./parse";
import WatchSheet from "./WatchSheet";
import type { BarnCamera, FalseAlarmReason, PauseMinutes, WatchEvent, WatchFeedback } from "./types";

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
  alertControls,
  canAck = true,
  notifiedEventIds = null,
  onClose,
  onCameraPause,
}: {
  barnId: string;
  camera: BarnCamera;
  canTrain: boolean;
  isOwner: boolean;
  alertControls: boolean;
  canAck?: boolean;
  notifiedEventIds?: Set<string> | null;
  onClose: () => void;
  onCameraPause?: (cameraId: string, pausedUntil: string | null, pausedBy: string | null) => void;
}) {
  const [events, setEvents] = useState<WatchEvent[]>([]);
  const [learned, setLearned] = useState("");
  const [reasonFor, setReasonFor] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState("");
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

  const act = async (event: WatchEvent, action: "cleaning" | "normal" | "real", pauseMinutes?: PauseMinutes) => {
    setBusy(event.id);
    setError("");
    try {
      const saved = await sendAlertAction(barnId, event.id, action, pauseMinutes);
      setEvents((rows) =>
        rows.map((row) =>
          row.id === event.id
            ? { ...row, acknowledged: saved.acknowledged !== false, action, actionBy: saved.actionBy, actionAt: saved.actionAt }
            : row,
        ),
      );
      setFeedback(actionFeedback(action, event, saved));
      if (action === "cleaning") onCameraPause?.(camera.id, saved.pausedUntil, saved.pausedBy);
    } catch (caught) {
      setError(caught instanceof ApiError ? alertControlErrorMessage(caught.code, caught.message) : "The alert could not be updated.");
    } finally {
      setBusy("");
    }
  };

  const clearCamera = async () => {
    setBusy("clear-all");
    setError("");
    try {
      const saved = await clearWatchAlerts(barnId, camera.id);
      const cleared = new Set(saved.cleared);
      setEvents((rows) => rows.map((row) => (cleared.has(row.id) ? { ...row, acknowledged: true, action: "clear_all" } : row)));
      setFeedback(clearAllCopy(saved.cleared.length, saved.skippedCritical.length));
    } catch (caught) {
      setError(caught instanceof ApiError ? alertControlErrorMessage(caught.code, caught.message) : "Alerts could not be cleared.");
    } finally {
      setBusy("");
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

  const openAlerts = events.filter((row) => !row.acknowledged);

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
      {alertControls && openAlerts.length ? (
        <button
          type="button"
          className="bw-btn-quiet"
          disabled={!!busy}
          aria-label={`Clear all non-serious alerts for ${camera.name}`}
          onClick={() => void clearCamera()}
        >
          {busy === "clear-all" ? "Clearing…" : "Clear all"}
        </button>
      ) : null}
      {feedback ? (
        <p className="bw-alert-feedback" role="status">
          {feedback}
        </p>
      ) : null}
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}
      {events.length === 0 ? <p className="bw-muted">No alerts for this camera yet.</p> : null}
      <ul className="bw-history">
        {events.map((event) => {
          const when = formatBarnTime(event.at || event.createdAt, event.timezone);
          const quiet = suppressedReasonLabel(event.suppressedReason);
          const grouped = rollupCopy(event);
          return (
            <li key={event.id} className="bw-alert-card">
              <AlertSnapshot barnId={barnId} event={event} stallName={event.cameraName || camera.name} />
              <div className="bw-alert-copy">
                <strong>{eventHeading(event)}</strong>
                <span className="bw-muted">
                  {when}
                  {when ? " · " : ""}
                  {severityLabel(event.severity)}
                </span>
                {grouped ? <span className="bw-muted">{grouped}</span> : null}
                {quiet ? <span className="bw-quiet-reason">{quiet}</span> : null}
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
                {alertControls && !event.acknowledged ? (
                  <AlertActionButtons event={event} busy={busy === event.id} onAction={(action, minutes) => void act(event, action, minutes)} />
                ) : null}
                {!alertControls && canAck && !event.acknowledged && (!notifiedEventIds || notifiedEventIds.has(event.id)) ? (
                  <button
                    type="button"
                    className="bw-btn"
                    disabled={busy === event.id}
                    onClick={() => {
                      setBusy(event.id);
                      void ackWatchEvent(barnId, event.id)
                        .then(() => setEvents((rows) => rows.map((row) => (row.id === event.id ? { ...row, acknowledged: true } : row))))
                        .catch((caught) => setError(caught instanceof ApiError ? caught.message : "The alarm could not be acknowledged."))
                        .finally(() => setBusy(""));
                    }}
                  >
                    {busy === event.id ? "Saving…" : "I've got it"}
                  </button>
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
