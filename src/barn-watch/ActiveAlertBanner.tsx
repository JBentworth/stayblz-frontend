import { useEffect, useState } from "react";
import { ApiError } from "../api";
import { useAuth } from "../auth";
import AlertActionButtons from "./AlertActionButtons";
import { ackWatchEvent, clearWatchAlerts, listWatchEvents, sendAlertAction } from "./api";
import { actionFeedback, clearAllCopy, eventHeading, eventTypeLabel, rollupCopy } from "./alertCopy";
import type { PauseMinutes, WatchEvent } from "./types";

export default function ActiveAlertBanner({
  barnId,
  alertControls,
  onEvents,
  onCameraPause,
}: {
  barnId: string;
  alertControls: boolean;
  onEvents?: (events: WatchEvent[]) => void;
  onCameraPause?: (cameraId: string, pausedUntil: string | null, pausedBy: string | null) => void;
}) {
  const { user } = useAuth();
  const [events, setEvents] = useState<WatchEvent[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const load = () => {
      void listWatchEvents(barnId, controller.signal, true)
        .then((rows) => {
          if (controller.signal.aborted) return;
          setEvents(rows);
          onEvents?.(rows);
        })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, 15_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [barnId, onEvents]);

  const active = events.filter((row) => !row.acknowledged);
  const acked = events.filter((row) => row.acknowledged);
  if (!active.length && !acked.length && !feedback) return null;

  const applyRows = (next: WatchEvent[]) => {
    setEvents(next);
    onEvents?.(next);
  };

  const ack = async (event: WatchEvent) => {
    setBusy(event.id);
    setError("");
    try {
      const next = await ackWatchEvent(barnId, event.id);
      const who = user?.displayName || "You";
      applyRows(
        events.map((row) =>
          row.id === event.id ? { ...row, acknowledged: next?.acknowledged !== false, acknowledgedBy: who } : row,
        ),
      );
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The alarm could not be acknowledged.");
    } finally {
      setBusy("");
    }
  };

  const act = async (event: WatchEvent, action: "cleaning" | "normal" | "real", pauseMinutes?: PauseMinutes) => {
    setBusy(event.id);
    setError("");
    try {
      const saved = await sendAlertAction(barnId, event.id, action, pauseMinutes);
      const who = user?.displayName || "You";
      applyRows(
        events.map((row) =>
          row.id === event.id
            ? { ...row, acknowledged: saved.acknowledged !== false, acknowledgedBy: who, action, actionBy: saved.actionBy, actionAt: saved.actionAt }
            : row,
        ),
      );
      setFeedback(actionFeedback(action, event, saved));
      if (action === "cleaning" && event.cameraId) onCameraPause?.(event.cameraId, saved.pausedUntil, saved.pausedBy);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The alert could not be updated.");
    } finally {
      setBusy("");
    }
  };

  const clearAll = async (cameraId?: string) => {
    setBusy(cameraId ? `clear-${cameraId}` : "clear-all");
    setError("");
    try {
      const saved = await clearWatchAlerts(barnId, cameraId);
      const cleared = new Set(saved.cleared);
      const who = user?.displayName || "You";
      applyRows(events.map((row) => (cleared.has(row.id) ? { ...row, acknowledged: true, acknowledgedBy: who, action: "clear_all" } : row)));
      setFeedback(clearAllCopy(saved.cleared.length, saved.skippedCritical.length));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Alerts could not be cleared.");
    } finally {
      setBusy("");
    }
  };

  const camerasWithActive = [...new Set(active.map((row) => row.cameraId).filter(Boolean))];

  return (
    <div className="bw-alerts-stack">
      {feedback ? (
        <p className="bw-alert-feedback" role="status">
          {feedback}
        </p>
      ) : null}
      {alertControls && active.length ? (
        <div className="bw-alert-clear">
          <button
            type="button"
            className="bw-btn-quiet"
            disabled={!!busy}
            aria-label="Clear all non-serious alerts"
            onClick={() => void clearAll()}
          >
            {busy === "clear-all" ? "Clearing…" : "Clear all"}
          </button>
          {camerasWithActive.length > 1
            ? camerasWithActive.map((cameraId) => {
                const name = active.find((row) => row.cameraId === cameraId)?.cameraName || "this camera";
                return (
                  <button
                    key={cameraId}
                    type="button"
                    className="bw-btn-quiet"
                    disabled={!!busy}
                    aria-label={`Clear all non-serious alerts for ${name}`}
                    onClick={() => void clearAll(cameraId)}
                  >
                    {busy === `clear-${cameraId}` ? "Clearing…" : `Clear all · ${name}`}
                  </button>
                );
              })
            : null}
        </div>
      ) : null}
      {active.map((event) => (
        <section key={event.id} className="bw-alarm" role="alert" aria-labelledby={`bw-alarm-${event.id}`}>
          <p className="bw-alarm-kicker">{eventTypeLabel(event.type)}</p>
          <h2 id={`bw-alarm-${event.id}`}>{eventHeading(event)}</h2>
          {rollupCopy(event) ? <p className="bw-alarm-rollup">{rollupCopy(event)}</p> : null}
          {error ? <p>{error}</p> : null}
          {alertControls ? (
            <AlertActionButtons event={event} busy={busy === event.id} onAction={(action, minutes) => void act(event, action, minutes)} />
          ) : (
            <button type="button" className="bw-alarm-ack" disabled={busy === event.id} onClick={() => void ack(event)}>
              {busy === event.id ? "Saving…" : "I've got it"}
            </button>
          )}
        </section>
      ))}
      {acked.map((event) => (
        <section key={event.id} className="bw-alarm is-acked" role="status">
          <p className="bw-alarm-kicker">Acknowledged</p>
          <h2>{eventHeading(event)}</h2>
          <p>{event.acknowledgedBy ? `${event.acknowledgedBy} has it.` : "Someone on the barn team has it."}</p>
        </section>
      ))}
    </div>
  );
}
