import { useEffect, useState } from "react";
import { ApiError } from "../api";
import { listWatchEvents, loadEventSnapshot, sendWatchFeedback } from "./api";
import { formatAlertTimes } from "./alertTime";
import WatchSheet from "./WatchSheet";
import type { BarnCamera, WatchEvent, WatchFeedback } from "./types";

const REASONS = [
  ["barn_chores", "Barn chores / turnout / walker"],
  ["person_in_stall", "Person in stall"],
  ["other_horse", "Other horse / animal"],
  ["lighting_camera", "Lighting / camera"],
  ["other", "Other"],
] as const;

function Snapshot({ path }: { path: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let objectUrl = "";
    void loadEventSnapshot(path, controller.signal)
      .then((url) => {
        objectUrl = url;
        if (!controller.signal.aborted) setSrc(url);
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);
  if (!src) return <div className="bw-history-snap is-empty">No snapshot</div>;
  return <img className="bw-history-snap" src={src} alt="" />;
}

export default function AlertHistory({
  barnId,
  camera,
  canTrain,
  onClose,
}: {
  barnId: string;
  camera: BarnCamera;
  canTrain: boolean;
  onClose: () => void;
}) {
  const [events, setEvents] = useState<WatchEvent[]>([]);
  const [error, setError] = useState("");
  const [reasonFor, setReasonFor] = useState("");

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
    return () => controller.abort();
  }, [barnId, camera.id, camera.name]);

  const mark = async (event: WatchEvent, label: Exclude<WatchFeedback, "">, reason?: string) => {
    try {
      const saved = await sendWatchFeedback(barnId, event.id, label, undefined, reason);
      setEvents((rows) => rows.map((row) => (row.id === event.id ? { ...row, feedback: saved?.label ?? label } : row)));
      setReasonFor("");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Feedback could not be saved.");
    }
  };

  return (
    <WatchSheet kicker="Barn Watch" title={`Alert history · ${camera.name}`} onClose={onClose} testId="barn-watch-history">
      <p className="bw-muted">Marks are saved for this camera. Only the owner or a manager can change restless sensitivity, and never for down, up-and-down, or no-video alerts.</p>
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}
      {events.length === 0 ? <p className="bw-muted">No alerts for this camera yet.</p> : null}
      <ul className="bw-history">
        {events.map((event) => {
          const times = formatAlertTimes(event.createdAt, event.barnTimezone);
          return (
            <li key={event.id} className="bw-history-card">
              {event.snapshotPath ? <Snapshot path={event.snapshotPath} /> : <div className="bw-history-snap is-empty">No snapshot</div>}
              <div className="bw-history-body">
                <strong>{event.message}</strong>
                <span className="bw-history-meta">
                  {times.viewer}
                  {times.differs ? ` · barn ${times.barn}` : ""}
                  {event.severity ? ` · ${event.severity}` : ""}
                </span>
                {event.label && event.label !== event.message ? <span className="bw-muted">{event.label}</span> : null}
                {event.feedback ? (
                  <span className="bw-muted">
                    {event.feedback === "real" ? "Marked real" : event.feedback === "missed" ? "Marked missed" : "Marked false alarm"}
                  </span>
                ) : null}
                {canTrain && !event.feedback ? (
                  <div className="bw-actions">
                    <button type="button" className="bw-btn" onClick={() => void mark(event, "real")}>
                      Real
                    </button>
                    <button type="button" className="bw-btn-quiet" onClick={() => setReasonFor(event.id)}>
                      False alarm
                    </button>
                    <button type="button" className="bw-btn-quiet" onClick={() => void mark(event, "missed")}>
                      Missed
                    </button>
                  </div>
                ) : null}
                {canTrain && reasonFor === event.id ? (
                  <div className="bw-reasons">
                    {REASONS.map(([id, label]) => (
                      <button key={id} type="button" className="bw-btn-quiet" onClick={() => void mark(event, "false_alarm", id)}>
                        {label}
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
