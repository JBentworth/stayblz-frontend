import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { API_BASE, ApiError } from "../api";
import { useAuth } from "../auth";
import AlertActionButtons from "./AlertActionButtons";
import FeedbackNoteSheet from "./FeedbackNoteSheet";
import { ackWatchEvent, clearWatchAlerts, listWatchEvents, sendAlertAction } from "./api";
import {
  actionFeedback,
  alertControlErrorMessage,
  alertNoteErrorAlias,
  falseAlarmToast,
  isCriticalAlert,
  alertGroupLabel,
  alarmsBarLabel,
  clearAllCopy,
  duringCleaningPause,
  eventHeading,
  eventTypeLabel,
  groupActiveAlerts,
  rollupCopy,
} from "./alertCopy";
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
  const [noteFor, setNoteFor] = useState<{
    eventIds: string[];
    action: "cleaning" | "normal" | "real";
    pauseMinutes?: PauseMinutes;
  } | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [open, setOpen] = useState(false);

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
  const grouped = groupActiveAlerts(events);
  if (!active.length && !feedback) return null;

  const applyRows = (next: WatchEvent[]) => {
    setEvents(next);
    onEvents?.(next);
  };

  const markAcked = (ids: Set<string>, extra?: Partial<WatchEvent>) => {
    const who = user?.displayName || "You";
    applyRows(
      events.map((row) => (ids.has(row.id) ? { ...row, acknowledged: true, acknowledgedBy: who, ...extra } : row)),
    );
  };

  const ackMany = async (rows: WatchEvent[], busyKey: string) => {
    setBusy(busyKey);
    setError("");
    try {
      for (const event of rows) await ackWatchEvent(barnId, event.id);
      markAcked(new Set(rows.map((row) => row.id)));
    } catch (caught) {
      setError(caught instanceof ApiError ? alertControlErrorMessage(caught.code, caught.message) : "The alarm could not be acknowledged.");
    } finally {
      setBusy("");
    }
  };

  const actMany = async (
    rows: WatchEvent[],
    action: "cleaning" | "normal" | "real" | "false_alarm",
    pauseMinutes: PauseMinutes | undefined,
    busyKey: string,
    falseAlarm?: { reason: string; note?: string },
  ) => {
    setBusy(busyKey);
    setError("");
    try {
      let last = null as Awaited<ReturnType<typeof sendAlertAction>> | null;
      for (const event of rows) last = await sendAlertAction(barnId, event.id, action, pauseMinutes, falseAlarm);
      const who = user?.displayName || "You";
      const ids = new Set(rows.map((row) => row.id));
      applyRows(
        events.map((row) =>
          ids.has(row.id)
            ? {
                ...row,
                acknowledged: last?.acknowledged !== false,
                acknowledgedBy: who,
                action,
                actionBy: last?.actionBy ?? "",
                actionAt: last?.actionAt ?? "",
              }
            : row,
        ),
      );
      if (action === "false_alarm" && rows[0]) {
        setFeedback(falseAlarmToast(isCriticalAlert(rows[0])));
        setNoteFor(null);
      } else if (last && rows[0] && action !== "false_alarm") {
        setFeedback(actionFeedback(action, rows[0], last));
        setNoteFor({ eventIds: rows.map((row) => row.id), action, pauseMinutes });
      }
      if (action === "cleaning" && rows[0]?.cameraId) onCameraPause?.(rows[0].cameraId, last?.pausedUntil ?? null, last?.pausedBy ?? null);
    } catch (caught) {
      setError(caught instanceof ApiError ? alertControlErrorMessage(caught.code, caught.message, alertNoteErrorAlias(caught.details)) : "The alert could not be updated.");
    } finally {
      setBusy("");
    }
  };

  const clearAll = async (cameraId?: string) => {
    setBusy(cameraId ? `clear-${cameraId}` : "clear-all");
    setError("");
    try {
      const saved = await clearWatchAlerts(barnId, cameraId);
      markAcked(new Set(saved.cleared), { action: "clear_all" });
      setFeedback(clearAllCopy(saved.cleared.length, saved.skippedCritical.length));
    } catch (caught) {
      setError(caught instanceof ApiError ? alertControlErrorMessage(caught.code, caught.message) : "Alerts could not be cleared.");
    } finally {
      setBusy("");
    }
  };

  const camerasWithActive = [...new Set(active.map((row) => row.cameraId).filter(Boolean))];

  return (
    <div className="bw-alerts-stack" data-testid="barn-watch-alarms">
      {feedback ? (
        <BarnWatchToast
          text={feedback}
          hold={noteOpen}
          onAddNote={noteFor ? () => setNoteOpen(true) : undefined}
          onClose={() => {
            setFeedback("");
            setNoteFor(null);
          }}
        />
      ) : null}
      {noteOpen && noteFor ? (
        <FeedbackNoteSheet
          busy={!!busy}
          onClose={() => setNoteOpen(false)}
          onSend={(note) => {
            void (async () => {
              setBusy("note");
              setError("");
              try {
                for (const eventId of noteFor.eventIds) {
                  await sendAlertAction(barnId, eventId, noteFor.action, noteFor.pauseMinutes, undefined, note);
                }
                setNoteOpen(false);
                setNoteFor(null);
                setFeedback("Note saved");
              } catch (caught) {
                setError(caught instanceof ApiError ? alertControlErrorMessage(caught.code, caught.message, alertNoteErrorAlias(caught.details)) : "The note could not be saved.");
              } finally {
                setBusy("");
              }
            })();
          }}
        />
      ) : null}
      {active.length ? (
        <div className="bw-alarm-bar">
          <button
            type="button"
            className="bw-alarm-toggle"
            aria-expanded={open}
            aria-controls="bw-alarm-panel"
            onClick={() => setOpen((value) => !value)}
          >
            {alarmsBarLabel(active.length)}
          </button>
          {alertControls ? (
            <button
              type="button"
              className="bw-btn-quiet"
              disabled={!!busy}
              aria-label="Clear all non-serious alerts"
              onClick={() => void clearAll()}
            >
              {busy === "clear-all" ? "Clearing…" : "Clear all"}
            </button>
          ) : null}
        </div>
      ) : null}
      {open && active.length ? (
        <div className="bw-alarm-panel" id="bw-alarm-panel">
          {alertControls && camerasWithActive.length > 1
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
          {error ? <p className="bw-error-text">{error}</p> : null}
          {grouped.critical.map((event) => (
            <section key={event.id} className="bw-alarm" role="alert" aria-labelledby={`bw-alarm-${event.id}`}>
              {event.snapshotPath || event.snapshotUrl ? (
                <img className="bw-alarm-shot" alt="" src={`${API_BASE}${event.snapshotPath || event.snapshotUrl}`} />
              ) : null}
              <p className="bw-alarm-kicker">{eventTypeLabel(event.type)}</p>
              <h2 id={`bw-alarm-${event.id}`}>{eventHeading(event)}</h2>
              {alertControls ? (
                <AlertActionButtons
                  event={event}
                  busy={busy === event.id}
                  onAction={(action, minutes, falseAlarm) => void actMany([event], action, minutes, event.id, falseAlarm)}
                />
              ) : (
                <button type="button" className="bw-alarm-ack" disabled={busy === event.id} onClick={() => void ackMany([event], event.id)}>
                  {busy === event.id ? "Saving…" : "I've got it"}
                </button>
              )}
            </section>
          ))}
          {grouped.groups.map((group) => {
            const lead = group.events[0]!;
            const label = alertGroupLabel(group);
            return (
              <section key={group.key} className="bw-alarm" role="alert" aria-labelledby={`bw-alarm-${group.key}`}>
                {lead.snapshotPath || lead.snapshotUrl ? (
                  <img className="bw-alarm-shot" alt="" src={`${API_BASE}${lead.snapshotPath || lead.snapshotUrl}`} />
                ) : null}
                <p className="bw-alarm-kicker">{eventTypeLabel(group.type)}</p>
                <h2 id={`bw-alarm-${group.key}`}>{duringCleaningPause(lead) ? `${label} · during cleaning pause` : label}</h2>
                {rollupCopy(lead) ? <p className="bw-alarm-rollup">{rollupCopy(lead)}</p> : null}
                {alertControls ? (
                  <AlertActionButtons
                    event={lead}
                    busy={busy === group.key}
                    onAction={(action, minutes, falseAlarm) => void actMany(group.events, action, minutes, group.key, falseAlarm)}
                  />
                ) : (
                  <button
                    type="button"
                    className="bw-alarm-ack"
                    disabled={busy === group.key}
                    onClick={() => void ackMany(group.events, group.key)}
                  >
                    {busy === group.key ? "Saving…" : "I've got it"}
                  </button>
                )}
              </section>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function BarnWatchToast({
  text,
  hold,
  onAddNote,
  onClose,
}: {
  text: string;
  hold?: boolean;
  onAddNote?: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (hold) return;
    const timer = window.setTimeout(onClose, onAddNote ? 12_000 : 6000);
    document.body.classList.add("has-bw-toast");
    return () => {
      document.body.classList.remove("has-bw-toast");
      window.clearTimeout(timer);
    };
  }, [text, hold, onAddNote, onClose]);

  return createPortal(
    <div className="bw-toast gx-layer" role="status">
      <p>{text}</p>
      {onAddNote ? (
        <button type="button" className="bw-toast-note" onClick={onAddNote}>
          Add note
        </button>
      ) : null}
      <button type="button" className="bw-toast-close" aria-label="Dismiss" onClick={onClose}>
        ×
      </button>
    </div>,
    document.body,
  );
}
