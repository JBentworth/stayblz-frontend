import { useState } from "react";
import { DEFAULT_PAUSE_MINUTES, FALSE_ALARM_CHOICES, PAUSE_CHOICES, isCriticalAlert } from "./alertCopy";
import WatchSheet from "./WatchSheet";
import type { PauseMinutes, WatchEvent } from "./types";

export type AlertAction = "cleaning" | "normal" | "real" | "false_alarm";

export default function AlertActionButtons({
  event,
  busy,
  onAction,
}: {
  event: WatchEvent;
  busy: boolean;
  onAction: (action: AlertAction, pauseMinutes?: PauseMinutes, falseAlarm?: { reason: string; note?: string }) => void;
}) {
  const critical = isCriticalAlert(event);
  const [picking, setPicking] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [other, setOther] = useState(false);
  const [note, setNote] = useState("");
  const camera = event.cameraName || "this camera";

  const closeSheet = () => {
    setSheet(false);
    setOther(false);
    setNote("");
  };

  const sendFalse = (reason: string) => {
    const trimmed = note.trim();
    onAction("false_alarm", undefined, { reason, ...(trimmed ? { note: trimmed } : {}) });
    closeSheet();
  };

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
    <>
      <div className={`bw-alert-actions${critical ? " is-critical" : ""}`} role="group" aria-label={`Alert actions for ${camera}`}>
        <button
          type="button"
          className="bw-alert-btn is-false"
          disabled={busy}
          aria-label={`False alarm for ${camera}`}
          onClick={() => setSheet(true)}
        >
          False alarm
        </button>
        <button
          type="button"
          className="bw-alert-btn is-clean"
          disabled={busy}
          aria-label={`Cleaning for ${camera}`}
          onClick={() => setPicking(true)}
        >
          Cleaning
        </button>
        <button
          type="button"
          className="bw-alert-btn is-real"
          disabled={busy}
          aria-label={`It's real for ${camera}`}
          onClick={() => onAction("real")}
        >
          {busy ? "Saving…" : "It's real"}
        </button>
      </div>
      {sheet ? (
        <WatchSheet title="Why was this false?" kicker={camera} onClose={closeSheet} testId="barn-watch-false-alarm">
          <div className="bw-false-reasons" role="group" aria-label="False alarm reason">
            {FALSE_ALARM_CHOICES.map((reason) => (
              <button
                key={reason.id}
                type="button"
                className="bw-alert-btn"
                disabled={busy}
                onClick={() => {
                  if (reason.id === "other") {
                    setOther(true);
                    return;
                  }
                  sendFalse(reason.id);
                }}
              >
                {reason.label}
              </button>
            ))}
          </div>
          {other ? (
            <div className="bw-false-other">
              <label className="bw-false-note">
                Optional note
                <input
                  value={note}
                  maxLength={200}
                  onChange={(event) => setNote(event.target.value)}
                  aria-label="False alarm note"
                />
              </label>
              <button type="button" className="bw-alert-btn is-false" disabled={busy} onClick={() => sendFalse("other")}>
                Send
              </button>
              {!critical ? (
                <button
                  type="button"
                  className="bw-alert-btn is-normal"
                  disabled={busy}
                  aria-label={`Normal movement for ${camera}`}
                  onClick={() => {
                    onAction("normal");
                    closeSheet();
                  }}
                >
                  Normal movement
                </button>
              ) : null}
            </div>
          ) : null}
        </WatchSheet>
      ) : null}
    </>
  );
}
