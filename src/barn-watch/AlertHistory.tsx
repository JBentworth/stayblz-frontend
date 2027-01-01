import { useEffect, useState } from "react";
import { ApiError } from "../api";
import { listWatchEvents, sendWatchFeedback } from "./api";
import WatchSheet from "./WatchSheet";
import FoalingBar from "./FoalingBar";
import type { BarnCamera, MareWatch, WatchEvent, WatchFeedback } from "./types";

export default function AlertHistory({
  barnId,
  camera,
  canTrain,
  onClose,
  mare = null,
  mode = "watch",
  foalingListEmpty = false,
  onAssign,
  onLogSign,
  onMarkFoaled,
}: {
  barnId: string;
  camera: BarnCamera;
  canTrain: boolean;
  onClose: () => void;
  mare?: MareWatch | null;
  mode?: string;
  foalingListEmpty?: boolean;
  onAssign?: () => void;
  onLogSign?: () => void;
  onMarkFoaled?: () => void;
}) {
  const [events, setEvents] = useState<WatchEvent[]>([]);
  const [error, setError] = useState("");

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

  const mark = async (event: WatchEvent, label: Exclude<WatchFeedback, "">) => {
    try {
      const saved = await sendWatchFeedback(barnId, event.id, label);
      setEvents((rows) => rows.map((row) => (row.id === event.id ? { ...row, feedback: saved?.label ?? label } : row)));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Feedback could not be saved.");
    }
  };

  return (
    <WatchSheet kicker="Barn Watch" title={`Alert history · ${camera.name}`} onClose={onClose} testId="barn-watch-history">
      <FoalingBar
        mare={mare}
        cameraName={camera.name}
        mode={mode}
        foalingListEmpty={foalingListEmpty}
        canManage={canTrain}
        onAssign={onAssign}
        onLogSign={onLogSign}
        onMarkFoaled={onMarkFoaled}
      />
      <p className="bw-muted">Your feedback trains this camera.</p>
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}
      {events.length === 0 ? <p className="bw-muted">No alerts for this camera yet.</p> : null}
      <ul className="bw-history">
        {events.map((event) => (
          <li key={event.id}>
            {event.snapshotUrl ? <img src={event.snapshotUrl} alt="" /> : null}
            {event.clipUrl ? (
              <a className="bw-btn-quiet" href={event.clipUrl} target="_blank" rel="noreferrer">
                Open clip
              </a>
            ) : null}
            <strong>{event.message}</strong>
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
                <button type="button" className="bw-btn-quiet" onClick={() => void mark(event, "false_alarm")}>
                  False alarm
                </button>
                <button type="button" className="bw-btn-quiet" onClick={() => void mark(event, "missed")}>
                  Missed
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </WatchSheet>
  );
}
