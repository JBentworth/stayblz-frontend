import { useState } from "react";
import { DEFAULT_PAUSE_MINUTES, FALSE_ALARM_CHOICES, FEEDBACK_NOTE_MAX, PAUSE_CHOICES, isCriticalAlert, trimFeedbackNote } from "./alertCopy";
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
  const [picked, setPicked] = useState("");
  const camera = event.cameraName || "this camera";
  const trimmed = trimFeedbackNote(note);

  const closeSheet = () => {
    setSheet(false);
    setOther(false);
    setNote("");
    setPicked("");
  };

  const sendFalse = (reason: string) => {
    onAction("false_alarm", undefined, { reason, ...(trimmed ? { note: trimmed } : {}) });
    closeSheet();
  };

  const chooseReason = (reason: string) => {
    if (reason === "other") {
      setOther(true);
      setPicked("other");
      return;
    }
    if (!trimmed) {
      sendFalse(reason);
      return;
    }
    setPicked(reason);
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
                aria-pressed={picked === reason.id}
                onClick={() => chooseReason(reason.id)}
              >
                {reason.label}
              </button>
            ))}
          </div>
          <label className="bw-false-note">
            Add a note (optional)
            <textarea
              value={note}
              maxLength={FEEDBACK_NOTE_MAX}
              rows={3}
              onChange={(event) => setNote(event.target.value.slice(0, FEEDBACK_NOTE_MAX))}
              aria-label="Add a note (optional)"
            />
          </label>
          <p className="bw-note-count" aria-live="polite">
            {note.length}/{FEEDBACK_NOTE_MAX}
          </p>
          <button
            type="button"
            className="bw-alert-btn is-false"
            disabled={busy || !picked || (picked !== "other" && !trimmed)}
            onClick={() => sendFalse(picked)}
          >
            Send
          </button>
          {other ? (
            <div className="bw-false-other">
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
