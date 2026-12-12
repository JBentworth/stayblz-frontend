import { useEffect, useState } from "react";

/** A photo slot that looks like Stayblz, not the browser's file button. */
export default function PhotoTiles({
  slots,
  files,
  onChange,
}: {
  slots: readonly (readonly [string, string])[];
  files: Record<string, File | undefined>;
  onChange: (id: string, file: File | null) => void;
}) {
  return (
    <fieldset className="reg-photos">
      <legend className="care-kicker">Photo checklist</legend>
      <div className="reg-photo-grid">
        {slots.map(([id, label]) => (
          <PhotoTile key={id} id={id} label={label} file={files[id]} onChange={onChange} />
        ))}
      </div>
    </fieldset>
  );
}

function PhotoTile({
  id,
  label,
  file,
  onChange,
}: {
  id: string;
  label: string;
  file: File | undefined;
  onChange: (id: string, file: File | null) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className={`reg-photo${preview ? " has-photo" : ""}`}>
      {preview ? (
        <>
          <img src={preview} alt="" />
          <span>{label}</span>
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
          <span className="reg-photo-mark" aria-hidden="true" />
          <strong>{label}</strong>
          <small>Add a photo</small>
        </label>
      )}
    </div>
  );
}
