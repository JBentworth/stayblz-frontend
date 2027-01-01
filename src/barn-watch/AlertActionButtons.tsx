import { useState } from "react";
import { DEFAULT_PAUSE_MINUTES, PAUSE_CHOICES, isCriticalAlert } from "./alertCopy";
import type { PauseMinutes, WatchEvent } from "./types";

export default function AlertActionButtons({
  event,
  busy,
  onAction,
}: {
  event: WatchEvent;
  busy: boolean;
  onAction: (action: "cleaning" | "normal" | "real", pauseMinutes?: PauseMinutes) => void;
}) {
  const critical = isCriticalAlert(event);
  const [picking, setPicking] = useState(false);
  const camera = event.cameraName || "this camera";

  if (picking) {
    return (
      <div className="bw-alert-actions" role="group" aria-label={`Pause duration for ${camera}`}>
        <p className="bw-alert-pick-lead">Pause alerts while you clean or handle</p>
        <div className="bw-pause-picks">
          {PAUSE_CHOICES.map((minutes) => (
            <button
              key={minutes}
              type="button"
              className={`bw-alert-btn${minutes === DEFAULT_PAUSE_MINUTES ? " is-default" : ""}`}
              aria-label={`${minutes} minutes${minutes === DEFAULT_PAUSE_MINUTES ? ", default" : ""}`}
              aria-pressed={minutes === DEFAULT_PAUSE_MINUTES}
              disabled={busy}
              onClick={() => onAction("cleaning", minutes)}
            >
              {minutes} min
            </button>
          ))}
        </div>
        <button type="button" className="bw-alert-btn is-quiet" disabled={busy} onClick={() => setPicking(false)}>
          Back
        </button>
      </div>
    );
  }

  return (
    <div className={`bw-alert-actions${critical ? " is-critical" : ""}`} role="group" aria-label={`Alert actions for ${camera}`}>
      {critical ? (
        <>
          <button
            type="button"
            className="bw-alert-btn is-real"
            disabled={busy}
            aria-label={`Real, I'm on it for ${camera}`}
            onClick={() => onAction("real")}
          >
            {busy ? "Saving…" : "Real, I'm on it"}
          </button>
          <button
            type="button"
            className="bw-alert-btn is-clean"
            disabled={busy}
            aria-label={`Cleaning / handling for ${camera}`}
            onClick={() => setPicking(true)}
          >
            Cleaning / handling
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="bw-alert-btn is-clean"
            disabled={busy}
            aria-label={`Cleaning / handling for ${camera}`}
            onClick={() => setPicking(true)}
          >
            Cleaning / handling
          </button>
          <button
            type="button"
            className="bw-alert-btn is-normal"
            disabled={busy}
            aria-label={`Normal movement for ${camera}`}
            onClick={() => onAction("normal")}
          >
            Normal movement
          </button>
          <button
            type="button"
            className="bw-alert-btn is-real"
            disabled={busy}
            aria-label={`Real, I'm on it for ${camera}`}
            onClick={() => onAction("real")}
          >
            {busy ? "Saving…" : "Real, I'm on it"}
          </button>
        </>
      )}
    </div>
  );
}
