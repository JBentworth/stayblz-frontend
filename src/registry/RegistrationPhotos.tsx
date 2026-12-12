import { useEffect } from "react";
import { ApiError, api } from "../api";
import { registryFilings } from "./api";
import {
  REG_ANGLES,
  passedPhotos,
  patchRegistrationPhotos,
  readMarkingsPayload,
  useRegistrationPhotos,
  type RegAngle,
  type RegSlot,
} from "./registrationPhotoStore";

const LABELS: Record<RegAngle, string> = {
  front: "Front",
  rear: "Rear",
  left: "Left side",
  right: "Right side",
};

function emptySlot(): RegSlot {
  return { preview: null, file: null, ok: false, issues: [], skipped: false, checking: false };
}

/** Horse-level registration photos. Every registration form on this horse uses the same four shots. */
export default function RegistrationPhotos({ horseId }: { horseId: string }) {
  const state = useRegistrationPhotos(horseId);
  const done = passedPhotos(state);
  const ready = done === REG_ANGLES.length;

  useEffect(() => {
    let live = true;
    api
      .get<unknown>(`/api/my-horses/${horseId}/markings`)
      .then((body) => {
        if (!live) return;
        const drawn = readMarkingsPayload(body);
        if (!drawn) return;
        patchRegistrationPhotos(horseId, (current) => ({
          ...current,
          aiOff: current.aiOff || drawn.aiOff,
          markings: drawn.description ? { description: drawn.description, status: drawn.status || "needs_owner_confirmation" } : current.markings,
          draft: drawn.description || current.draft,
          confirmed: drawn.status === "confirmed",
        }));
      })
      .catch((error) => {
        if (error instanceof ApiError && error.status === 404) return;
      });
    return () => {
      live = false;
    };
  }, [horseId]);

  async function upload(angle: RegAngle, file: File | null) {
    if (!file) {
      patchRegistrationPhotos(horseId, (current) => ({
        ...current,
        confirmed: false,
        slots: { ...current.slots, [angle]: emptySlot() },
      }));
      return;
    }
    const preview = URL.createObjectURL(file);
    patchRegistrationPhotos(horseId, (current) => ({
      ...current,
      confirmed: false,
      slots: { ...current.slots, [angle]: { preview, file, ok: false, issues: [], skipped: false, checking: true } },
    }));
    const result = await registryFilings.checkPhoto(horseId, angle, file, file.type || "image/jpeg");
    if ("failed" in result) {
      patchRegistrationPhotos(horseId, (current) => ({
        ...current,
        slots: { ...current.slots, [angle]: { preview, file, ok: false, issues: [], skipped: false, checking: false } },
      }));
      return;
    }
    if ("skipped" in result && result.skipped) {
      patchRegistrationPhotos(horseId, (current) => ({
        ...current,
        aiOff: true,
        slots: { ...current.slots, [angle]: { preview, file, ok: true, issues: [], skipped: true, checking: false } },
      }));
      return;
    }
    const issues = "issues" in result ? result.issues : [];
    const drawn = "markings" in result ? result.markings : null;
    patchRegistrationPhotos(horseId, (current) => ({
      ...current,
      slots: { ...current.slots, [angle]: { preview, file, ok: issues.length === 0, issues, skipped: false, checking: false } },
      ...(drawn?.description
        ? { markings: { description: drawn.description, status: "needs_owner_confirmation" }, draft: drawn.description, confirmed: false }
        : { confirmed: false }),
    }));
  }

  async function confirm() {
    const description = state.draft.trim();
    if (!description) return;
    patchRegistrationPhotos(horseId, (current) => ({
      ...current,
      confirmed: true,
      markings: { description, status: "confirmed" },
      notice: "Saved for this horse. It is not sent until you file a form.",
    }));
    try {
      await api.post(`/api/my-horses/${horseId}/markings`, { description, status: "confirmed" });
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) {
        patchRegistrationPhotos(horseId, (current) => ({
          ...current,
          notice: "The markings stay on this page. They could not be saved to the server yet.",
        }));
      }
    }
  }

  return (
    <div className="dc-reg-photos" data-reg-count={done}>
      <div className="dc-reg-head">
        <h3>Registration photos</h3>
        <span className="reg-photo-count" aria-label={`${done} of 4 photos`}>{done}/4</span>
      </div>
      <p className="care-note">Clean horse, plain background, whole body in frame. These four photos are used on every registration form for this horse.</p>
      <div className="dc-reg-grid">
        {REG_ANGLES.map((id) => {
          const slot = state.slots[id];
          const label = LABELS[id];
          return (
            <div key={id} className={`reg-photo dc-reg-tile${slot.preview ? " has-photo" : ""}`}>
              {slot.preview ? <img src={slot.preview} alt="" /> : <span className="reg-photo-mark" aria-hidden="true" />}
              <strong>{label}</strong>
              {slot.checking && <small>Checking…</small>}
              {slot.issues.length > 0 && <small>{slot.issues.join(", ")}</small>}
              <label className="cm-btn cm-btn-sm">
                {slot.preview ? "Replace" : "Add photo"}
                <input
                  className="dc-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  aria-label={`${label} registration photo`}
                  onChange={(event) => {
                    void upload(id, event.target.files?.[0] ?? null);
                    event.target.value = "";
                  }}
                />
              </label>
            </div>
          );
        })}
      </div>
      {ready && state.aiOff && (
        <div className="dc-markings">
          <h4>AI markings coming soon</h4>
          <p className="care-note">Describe the markings yourself. Nothing is put on a form until you confirm it.</p>
          <label className="dc-field">
            <span>Markings</span>
            <textarea value={state.draft} rows={3} onChange={(event) => patchRegistrationPhotos(horseId, { draft: event.target.value, confirmed: false })} />
          </label>
          <button type="button" className="cm-btn cm-btn-primary" disabled={!state.draft.trim() || state.confirmed} onClick={() => void confirm()}>
            {state.confirmed ? "Confirmed" : "Check and confirm"}
          </button>
        </div>
      )}
      {ready && !state.aiOff && (
        <div className="dc-markings">
          <h4>Markings drawn by AI</h4>
          <figure className="dc-outline-wrap">
            <HorseOutline />
            <figcaption>Check and confirm</figcaption>
          </figure>
          <p>{state.draft || state.markings?.description || "The drawing is ready for you to check."}</p>
          <p className="care-note">Stayblz does not put this on a form until you confirm it.</p>
          <label className="dc-field">
            <span>Edit the markings</span>
            <textarea value={state.draft} rows={3} onChange={(event) => patchRegistrationPhotos(horseId, { draft: event.target.value, confirmed: false })} />
          </label>
          <button type="button" className="cm-btn cm-btn-primary" disabled={!state.draft.trim() || state.confirmed} onClick={() => void confirm()}>
            {state.confirmed ? "Confirmed" : "Check and confirm"}
          </button>
        </div>
      )}
      {state.notice && <p role="status">{state.notice}</p>}
    </div>
  );
}

/** The same four photos, shown on a registration form. Uploading stays on the horse panel. */
export function RegistrationPhotoReuse({ horseId }: { horseId: string }) {
  const state = useRegistrationPhotos(horseId);
  const done = passedPhotos(state);
  const text = state.confirmed ? state.draft.trim() : "";
  return (
    <div className="dc-reg-reuse">
      <h4>Registration photos</h4>
      <p className="care-note">This form uses the four photos uploaded once for this horse ({done}/4).</p>
      <div className="dc-reg-grid">
        {REG_ANGLES.map((id) => (
          <div key={id} className={`reg-photo dc-reg-tile${state.slots[id].preview ? " has-photo" : ""}`}>
            {state.slots[id].preview ? <img src={state.slots[id].preview!} alt="" /> : <span className="reg-photo-mark" aria-hidden="true" />}
            <strong>{LABELS[id]}</strong>
          </div>
        ))}
      </div>
      <p>{text || "Confirm the markings under Registration photos before they go on this form."}</p>
    </div>
  );
}

function HorseOutline() {
  return (
    <svg className="dc-outline" viewBox="0 0 280 150" role="img" aria-label="Horse outline with drawn markings">
      <path
        d="M40 92c8-18 20-28 36-30 6-10 16-22 30-24 10-2 18 4 22 12 8-6 20-8 32-4 14 4 22 16 24 28 10 2 22 8 28 18 4 8 2 16-4 20-2 10-8 16-16 18l-8 16h-14l-4-14c-10 2-22 2-32-2l-6 16h-14l2-18c-12 4-22 2-30-6-6-6-8-14-6-22-8-2-14-10-14-18z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <ellipse className="dc-outline-mark" cx="118" cy="58" rx="10" ry="6" />
      <ellipse className="dc-outline-mark" cx="168" cy="108" rx="8" ry="12" />
      <ellipse className="dc-outline-mark" cx="78" cy="108" rx="7" ry="11" />
    </svg>
  );
}
