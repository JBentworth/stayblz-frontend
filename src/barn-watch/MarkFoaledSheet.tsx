import { useState } from "react";
import { ApiError } from "../api";
import { markCameraFoaled } from "./api";
import WatchSheet from "./WatchSheet";
import type { BarnCamera, MareWatch } from "./types";

export default function MarkFoaledSheet({
  barnId,
  camera,
  onClose,
  onSaved,
}: {
  barnId: string;
  camera: BarnCamera;
  onClose: () => void;
  onSaved: (mare: MareWatch | null) => void;
}) {
  const [foaledAt, setFoaledAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [foalSex, setFoalSex] = useState("filly");
  const [foalColor, setFoalColor] = useState("");
  const [notes, setNotes] = useState("");
  const [keepWatch, setKeepWatch] = useState(true);
  const [leaveMode, setLeaveMode] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const saved = await markCameraFoaled(barnId, camera.id, {
        foaledAt: new Date(foaledAt).toISOString(),
        foalSex,
        foalColor,
        notes,
        keepPostFoalingWatch: keepWatch,
        leaveFoalingMode: leaveMode,
      });
      onSaved(saved.mare);
      onClose();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "The foaling could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <WatchSheet
      kicker="Foaling"
      title={`Mark foaled · ${camera.name}`}
      onClose={onClose}
      testId="barn-watch-mark-foaled"
      footer={
        <button type="button" className="bw-btn" disabled={saving} onClick={() => void save()}>
          {saving ? "Saving…" : "Save foaling"}
        </button>
      }
    >
      <label className="bw-field">
        Foaling date and time
        <input type="datetime-local" value={foaledAt} onChange={(event) => setFoaledAt(event.target.value)} />
      </label>
      <label className="bw-field">
        Foal sex
        <select value={foalSex} onChange={(event) => setFoalSex(event.target.value)}>
          <option value="filly">Filly</option>
          <option value="colt">Colt</option>
        </select>
      </label>
      <label className="bw-field">
        Color
        <input value={foalColor} onChange={(event) => setFoalColor(event.target.value)} />
      </label>
      <label className="bw-field">
        Notes
        <textarea value={notes} onChange={(event) => setNotes(event.target.value)} />
      </label>
      <label className="bw-check">
        <input type="checkbox" checked={keepWatch} onChange={(event) => setKeepWatch(event.target.checked)} /> Keep a post-foaling watch for 36 hours
      </label>
      <label className="bw-check">
        <input type="checkbox" checked={leaveMode} onChange={(event) => setLeaveMode(event.target.checked)} /> Switch this camera out of Foaling mode
      </label>
      {error ? (
        <p className="bw-error-text" role="alert">
          {error}
        </p>
      ) : null}
    </WatchSheet>
  );
}
