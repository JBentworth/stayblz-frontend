import { useState } from "react";
import { ApiError } from "../api";
import { pauseCamera } from "./api";
import { DEFAULT_PAUSE_MINUTES, PAUSE_CHOICES, alertControlErrorMessage } from "./alertCopy";
import type { BarnCamera, PauseMinutes } from "./types";

export default function CameraPauseControl({
  barnId,
  camera,
  enabled,
  onChange,
}: {
  barnId: string;
  camera: BarnCamera;
  enabled: boolean;
  onChange: (cameraId: string, pausedUntil: string | null, pausedBy: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!enabled) return null;

  const pause = async (minutes: PauseMinutes) => {
    setBusy(true);
    setError("");
    try {
      const saved = await pauseCamera(barnId, camera.id, minutes);
      onChange(camera.id, saved.pausedUntil, saved.pausedBy);
      setOpen(false);
    } catch (caught) {
      setError(caught instanceof ApiError ? alertControlErrorMessage(caught.code, caught.message) : "The stall could not be paused.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bw-pause-control">
      <button
        type="button"
        className="bw-pause-btn"
        aria-label={`Pause alerts for ${camera.name}`}
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen((value) => !value)}
      >
        Pause
      </button>
      {open ? (
        <div className="bw-pause-picks" role="group" aria-label={`Pause duration for ${camera.name}`}>
          {PAUSE_CHOICES.map((minutes) => (
            <button
              key={minutes}
              type="button"
              className={`bw-btn-quiet${minutes === DEFAULT_PAUSE_MINUTES ? " is-on" : ""}`}
              aria-label={`${minutes} minutes${minutes === DEFAULT_PAUSE_MINUTES ? ", default" : ""}`}
              disabled={busy}
              onClick={() => void pause(minutes)}
            >
              {minutes} min
            </button>
          ))}
        </div>
      ) : null}
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
