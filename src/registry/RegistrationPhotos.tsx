import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "../api";
import { useFeatures } from "../features/flags";
import { registryFilings } from "./api";
import PhotoAngleIcon from "./PhotoAngleIcon";
import {
  FACE_LABEL,
  FACE_MARKS,
  LEG_LABEL,
  LEG_MARKS,
  LEG_NAME,
  LEGS,
  REG_ANGLES,
  describeMarkings,
  emptyMarkings,
  passedPhotos,
  patchRegistrationPhotos,
  readMarkingsRecord,
  useRegistrationPhotos,
  type FaceMark,
  type HorseMarkings,
  type LegMark,
  type LegName,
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

function withChart(current: HorseMarkings, chart: HorseMarkings) {
  const previous = describeMarkings(current);
  const next = describeMarkings(chart);
  const description = !current.description || current.description === previous ? next : current.description;
  return { ...chart, description };
}

/** Horse-level registration photos. Every registration form on this horse uses the same four shots. */
export default function RegistrationPhotos({ horseId }: { horseId: string }) {
  const flags = useFeatures();
  const state = useRegistrationPhotos(horseId);
  const started = useRef("");
  const done = passedPhotos(state);
  const ready = done === REG_ANGLES.length;
  const [markingsTick, setMarkingsTick] = useState(0);

  useEffect(() => {
    if (!flags.aiMarkings) return;
    let live = true;
    api
      .get<unknown>(`/api/my-horses/${horseId}/markings`)
      .then((body) => {
        if (!live) return;
        const saved = readMarkingsRecord(body);
        if (!saved?.status) return;
        patchRegistrationPhotos(horseId, (current) => ({
          ...current,
          chart: saved.chart,
          draft: saved.chart.description,
          svg: saved.svg,
          confirmed: saved.status === "confirmed",
          draw: "done",
          aiOff: false,
        }));
      })
      .catch((error) => {
        if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return;
        if (!live) return;
        patchRegistrationPhotos(horseId, { notice: "Markings aren't available right now. Try again." });
      });
    return () => {
      live = false;
    };
  }, [flags.aiMarkings, horseId, markingsTick]);

  useEffect(() => {
    if (!flags.aiMarkings || !ready || state.draw !== "idle") return;
    const key = `${horseId}:${state.drawToken}`;
    if (started.current === key) return;
    started.current = key;
    let live = true;
    patchRegistrationPhotos(horseId, { draw: "pending" });
    api
      .post<unknown>(`/api/my-horses/${horseId}/markings/draw`, {})
      .then((body) => {
        if (!live) return;
        const drawn = readMarkingsRecord(body);
        const chart = drawn?.chart ?? emptyMarkings();
        patchRegistrationPhotos(horseId, {
          draw: "done",
          aiOff: false,
          confirmed: false,
          chart,
          draft: chart.description,
          svg: drawn?.svg ?? "",
          notice: "",
        });
      })
      .catch((error) => {
        if (!live) return;
        const unavailable = error instanceof ApiError && (error.status === 503 || error.code === "ai_unavailable" || error.status === 404);
        const waiting = error instanceof ApiError && (error.status === 422 || error.code === "photos_required");
        patchRegistrationPhotos(horseId, (current) => ({
          ...current,
          draw: "done",
          aiOff: unavailable || current.aiOff,
          notice: waiting ? "All four photos have to pass the check before a drawing. You can still describe the markings and confirm them." : current.notice,
        }));
      });
    return () => {
      live = false;
      if (started.current === key) started.current = "";
    };
    // draw is set to pending inside this effect. Depending on it would cancel the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flags.aiMarkings, horseId, ready, state.drawToken]);

  function editChart(next: HorseMarkings, typed = false) {
    patchRegistrationPhotos(horseId, (current) => {
      const chart = typed ? next : withChart(current.chart, next);
      return { ...current, chart, draft: chart.description, confirmed: false, notice: "" };
    });
  }

  function toggleFace(mark: FaceMark) {
    const face = state.chart.face.includes(mark) ? state.chart.face.filter((item) => item !== mark) : [...state.chart.face, mark];
    editChart({ ...state.chart, face });
  }

  function setLeg(leg: LegName, mark: LegMark) {
    editChart({ ...state.chart, legs: { ...state.chart.legs, [leg]: mark } });
  }

  async function upload(angle: RegAngle, file: File | null) {
    if (!file) {
      patchRegistrationPhotos(horseId, (current) => ({
        ...current,
        confirmed: false,
        draw: "idle",
        drawToken: current.drawToken + 1,
        slots: { ...current.slots, [angle]: emptySlot() },
      }));
      return;
    }
    const preview = URL.createObjectURL(file);
    patchRegistrationPhotos(horseId, (current) => ({
      ...current,
      confirmed: false,
      draw: "idle",
      drawToken: current.drawToken + 1,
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
    patchRegistrationPhotos(horseId, (current) => ({
      ...current,
      slots: { ...current.slots, [angle]: { preview, file, ok: issues.length === 0, issues, skipped: false, checking: false } },
    }));
  }

  async function confirm() {
    const description = state.chart.description.trim();
    const blank = !description && state.chart.face.length === 0 && LEGS.every((leg) => state.chart.legs[leg] === "none");
    if (blank || state.confirmed) return;
    patchRegistrationPhotos(horseId, { notice: "" });
    try {
      const saved = await api.put<unknown>(`/api/my-horses/${horseId}/markings/confirm`, { description });
      const next = readMarkingsRecord(saved);
      patchRegistrationPhotos(horseId, (current) => ({
        ...current,
        confirmed: true,
        chart: next?.chart ?? { ...current.chart, description },
        draft: next?.chart.description || description,
        svg: next?.svg || current.svg,
        notice: "Saved for this horse. It is not sent until you file a form.",
      }));
    } catch (error) {
      if (error instanceof ApiError && error.status === 503 && error.code === "schema_pending") {
        patchRegistrationPhotos(horseId, { notice: "Marking confirmation is not available yet. Try again." });
        return;
      }
      if (error instanceof ApiError && error.status === 404) {
        patchRegistrationPhotos(horseId, {
          confirmed: true,
          draft: description,
          notice: "Saved on this page. The markings service is not available yet.",
        });
        return;
      }
      patchRegistrationPhotos(horseId, { notice: "The markings stay on this page. They could not be saved. Try again." });
    }
  }

  const showMarkings = flags.aiMarkings && (ready || state.draw !== "idle" || state.confirmed || !!state.svg);
  const canConfirm = !!state.chart.description.trim() || state.chart.face.length > 0 || LEGS.some((leg) => state.chart.legs[leg] !== "none");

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
              {slot.preview ? <img src={slot.preview} alt="" /> : <PhotoAngleIcon angle={id} />}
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
      {showMarkings && (
        <div className="dc-markings">
          <h4>{state.aiOff ? "AI markings coming soon" : "Markings drawn by AI"}</h4>
          {state.draw === "pending" && <p role="status">Drawing the markings…</p>}
          {state.aiOff && <p className="care-note">Describe the markings yourself. Nothing is put on a form until you confirm it.</p>}
          {!state.aiOff && state.svg && (
            <figure className="dc-outline-wrap">
              <img className="dc-outline" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(state.svg)}`} alt="Horse outline with drawn markings" />
              <figcaption>Check and confirm</figcaption>
            </figure>
          )}
          {!state.aiOff && <p className="care-note">Stayblz does not put this on a form until you confirm it.</p>}
          <div className="dc-mark-row">
            <span id="dc-face-label">Face</span>
            <div className="dc-chips" role="group" aria-labelledby="dc-face-label">
              {FACE_MARKS.map((mark) => (
                <button key={mark} type="button" aria-pressed={state.chart.face.includes(mark)} onClick={() => toggleFace(mark)}>
                  {FACE_LABEL[mark]}
                </button>
              ))}
            </div>
          </div>
          {LEGS.map((leg) => (
            <div className="dc-mark-row" key={leg}>
              <span id={`dc-leg-${leg}`}>{LEG_NAME[leg]}</span>
              <div className="dc-chips" role="group" aria-labelledby={`dc-leg-${leg}`}>
                {LEG_MARKS.map((mark) => (
                  <button key={mark} type="button" aria-pressed={state.chart.legs[leg] === mark} onClick={() => setLeg(leg, mark)}>
                    {LEG_LABEL[mark]}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <label className="dc-field">
            <span>{state.aiOff ? "Markings" : "Edit the markings"}</span>
            <textarea
              value={state.chart.description}
              rows={3}
              onChange={(event) => editChart({ ...state.chart, description: event.target.value }, true)}
            />
          </label>
          <button type="button" className="cm-btn cm-btn-primary" disabled={!canConfirm || state.confirmed} onClick={() => void confirm()}>
            {state.confirmed ? "Confirmed" : "Confirm"}
          </button>
        </div>
      )}
      {state.notice && (
        <p role="status">
          {state.notice}{" "}
          {/try again/i.test(state.notice) ? (
            <button type="button" className="cm-btn" onClick={() => setMarkingsTick((value) => value + 1)}>Try again</button>
          ) : null}
        </p>
      )}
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
            {state.slots[id].preview ? <img src={state.slots[id].preview!} alt="" /> : <PhotoAngleIcon angle={id} />}
            <strong>{LABELS[id]}</strong>
          </div>
        ))}
      </div>
      {state.confirmed && state.svg && (
        <img className="dc-outline" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(state.svg)}`} alt="Confirmed markings" />
      )}
      <p>{text || "Confirm the markings under Registration photos before they go on this form."}</p>
    </div>
  );
}
