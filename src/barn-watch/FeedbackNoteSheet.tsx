import { useState } from "react";
import { FEEDBACK_NOTE_MAX, trimFeedbackNote } from "./alertCopy";
import WatchSheet from "./WatchSheet";

export default function FeedbackNoteSheet({
  busy,
  onClose,
  onSend,
}: {
  busy: boolean;
  onClose: () => void;
  onSend: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  const trimmed = trimFeedbackNote(note);

  return (
    <WatchSheet title="Add a note" kicker="Optional" onClose={onClose} testId="barn-watch-note">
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
        disabled={busy || !trimmed}
        onClick={() => onSend(trimmed)}
      >
        Send note
      </button>
    </WatchSheet>
  );
}
