import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { ApiError, nominationsApi } from "./api";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, string> = {
  "image/jpeg": "image/jpeg",
  "image/png": "image/png",
  "image/webp": "image/webp",
};

/** Admin sheet for replacing a track's seed photo. The server checks the role again. */
export default function TrackPhotoSheet({
  trackId,
  name,
  hasOverride,
  onClose,
  onSaved,
}: {
  trackId: string;
  name: string;
  hasOverride: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const titleId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [credit, setCredit] = useState("");
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function choose(next: File | null) {
    setError("");
    if (!next) {
      setFile(null);
      return;
    }
    if (!TYPES[next.type]) {
      setFile(null);
      setError("Use a JPG, PNG, or WebP image.");
      return;
    }
    if (next.size > MAX_BYTES) {
      setFile(null);
      setError("That image is over 10 MB.");
      return;
    }
    setFile(next);
  }

  async function save() {
    if (!file || busy) return;
    const link = source.trim();
    if (link && !/^https:\/\//i.test(link)) {
      setError("The source link must start with https://");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await nominationsApi.uploadTrackPhoto(trackId, file, TYPES[file.type], credit.trim(), link);
      onSaved();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That photo couldn't be saved.");
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await nominationsApi.removeTrackPhoto(trackId);
      onSaved();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "That photo couldn't be removed.");
      setBusy(false);
    }
  }

  return createPortal(
    <div className="nom-photo-back gx-layer" onClick={onClose}>
      <div
        className="nom-photo-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId}>Change photo</h2>
        <p className="nom-photo-note">JPG, PNG, or WebP, up to 10 MB. This replaces the directory photo for {name}.</p>
        <label className="nom-photo-file">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => choose(event.target.files?.[0] ?? null)}
          />
          <span>{file ? file.name : "Choose image"}</span>
        </label>
        <label className="nom-photo-field">
          Credit
          <input value={credit} maxLength={160} onChange={(event) => setCredit(event.target.value)} />
        </label>
        <label className="nom-photo-field">
          Source link
          <input value={source} inputMode="url" placeholder="https://" onChange={(event) => setSource(event.target.value)} />
        </label>
        {error ? (
          <p className="nom-error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="button" className="nom-btn nom-photo-save" disabled={!file || busy} onClick={() => void save()}>
          Save photo
        </button>
        {hasOverride ? (
          <button type="button" className="nom-btn" disabled={busy} onClick={() => void remove()}>
            Remove override
          </button>
        ) : null}
        <button type="button" className="nom-btn nom-btn-quiet" onClick={onClose}>
          Close
        </button>
      </div>
    </div>,
    document.body,
  );
}
