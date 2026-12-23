import { useEffect, useState } from "react";
import {
  PHOTO_ISSUE_LABEL,
  REQUIRED_PHOTO_SLOTS,
  registryFilings,
  type PhotoIssue,
} from "./api";
import PhotoAngleIcon from "./PhotoAngleIcon";
import type { RegAngle } from "./registrationPhotoStore";

const REQUIRED_IDS = new Set<string>(REQUIRED_PHOTO_SLOTS.map(([id]) => id));

function issueLabel(code: string): string {
  if (code in PHOTO_ISSUE_LABEL) return PHOTO_ISSUE_LABEL[code as PhotoIssue];
  if (code === "retake") return "Retake this photo";
  return "Retake this photo";
}

/** Photo checklist for a registration filing. Required angles are a 2×2; three-quarter is optional. */
export default function PhotoTiles({
  horseId,
  slots,
  files,
  onChange,
}: {
  horseId: string;
  slots: readonly (readonly [string, string])[];
  files: Record<string, File | undefined>;
  onChange: (id: string, file: File | null) => void;
}) {
  const required = slots.filter(([id]) => REQUIRED_IDS.has(id));
  const optional = slots.filter(([id]) => !REQUIRED_IDS.has(id));
  const done = required.filter(([id]) => files[id]).length;

  return (
    <fieldset className="reg-photos">
      <legend className="reg-photo-head">
        <span className="care-kicker">Photo checklist</span>
        <span className="reg-photo-count" aria-label={`${done} of ${required.length} required photos`}>{done}/{required.length}</span>
      </legend>
      <div className="reg-photo-tips">
        <p className="care-kicker">Photo tips</p>
        <p>Clean and dry. No blankets, wraps, boots, fly masks, or heavy mud.</p>
        <p>Stand the horse square on level ground in good daylight, with all four legs down to the hooves and the full face in view. Use a plain background, and take each side straight on.</p>
        <p>The AI draws the markings from these photos. You confirm them.</p>
      </div>
      <div className="reg-photo-grid">
        {required.map(([id, label]) => (
          <PhotoTile key={id} horseId={horseId} id={id} label={label} required file={files[id]} onChange={onChange} />
        ))}
      </div>
      {optional.length > 0 && (
        <div className="reg-photo-grid">
          {optional.map(([id, label]) => (
            <PhotoTile key={id} horseId={horseId} id={id} label={label} file={files[id]} onChange={onChange} />
          ))}
        </div>
      )}
    </fieldset>
  );
}

function PhotoTile({
  horseId,
  id,
  label,
  required,
  file,
  onChange,
}: {
  horseId: string;
  id: string;
  label: string;
  required?: boolean;
  file: File | undefined;
  onChange: (id: string, file: File | null) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [checking, setChecking] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!file) {
      setIssues([]);
      setCheckFailed(false);
      setChecking(false);
      return;
    }
    let live = true;
    setChecking(true);
    setIssues([]);
    setCheckFailed(false);
    registryFilings
      .checkPhoto(horseId, id, file, file.type || "application/octet-stream")
      .then((result) => {
        if (!live) return;
        if ("skipped" in result) return;
        if ("failed" in result) {
          setCheckFailed(true);
          return;
        }
        setIssues(result.issues);
      })
      .finally(() => {
        if (live) setChecking(false);
      });
    return () => {
      live = false;
    };
  }, [file, horseId, id]);

  const need = required ? "Required" : "Optional";

  return (
    <div className={`reg-photo${preview ? " has-photo" : ""}${required ? "" : " is-optional"}${issues.length ? " has-issue" : ""}`}>
      {preview ? (
        <>
          <img src={preview} alt="" />
          <span>{label}</span>
          <p className="reg-photo-need">{need}</p>
          {checking && <p className="reg-photo-check">Checking…</p>}
          {issues.length > 0 && (
            <ul className="reg-photo-issues">
              {issues.map((code) => (
                <li key={code}>{issueLabel(code)}</li>
              ))}
            </ul>
          )}
          {issues.length > 0 && <p className="reg-photo-retake">Retake this photo</p>}
          {checkFailed && <p className="reg-photo-check">This photo couldn't be checked.</p>}
          <div className="reg-photo-actions">
            <label className="cm-btn cm-btn-sm">
              Retake
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label={`Retake ${label} photo`}
                onChange={(e) => {
                  onChange(id, e.target.files?.[0] ?? null);
                  e.target.value = "";
                }}
              />
            </label>
            <button type="button" className="cm-btn cm-btn-sm" onClick={() => onChange(id, null)}>
              Remove
            </button>
          </div>
        </>
      ) : (
        <label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label={`${label} photo`}
            onChange={(e) => {
              onChange(id, e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />
          <PhotoAngleIcon angle={(id === "three-quarter" ? "three-quarter" : id) as RegAngle | "three-quarter"} />
          <strong>{label}</strong>
          <small className="reg-photo-need">{need}</small>
          <small>Add a photo</small>
        </label>
      )}
    </div>
  );
}
