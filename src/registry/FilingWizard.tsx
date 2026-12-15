import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Modal from "../components/Modal";
import { api } from "../api";
import type { HorseDetail } from "../components/community/api";
import { documentCenterApi, titleCase, type FilingMethod, type RegistryForm } from "./documentCenterApi";
import { GlassDate } from "./DocumentCenter";
import {
  JOCKEY_CLUB_IR,
  clearDraft,
  draftHasWork,
  jcSurface,
  openJockeyClubWindow,
  copyRows,
  fieldInput,
  filingEmail,
  isJockeyClub,
  loadDraft,
  saveDraft,
  wizardSteps,
  type WizardStep,
} from "./filingWizardUtils";
import { registryFilings } from "./api";
import SignHere from "./SignHere";
import {
  FACE_LABEL,
  FACE_MARKS,
  LEG_LABEL,
  LEG_MARKS,
  LEG_NAME,
  LEGS,
  REG_ANGLES,
  describeMarkings,
  passedPhotos,
  patchRegistrationPhotos,
  resetRegistrationPhotos,
  readMarkingsRecord,
  useRegistrationPhotos,
  type FaceMark,
  type HorseMarkings,
  type LegMark,
  type LegName,
  type RegAngle,
} from "./registrationPhotoStore";

const ANGLE_LABEL = { front: "Front", rear: "Rear", left: "Left side", right: "Right side" } as const;

/**
 * One decision per screen. AQHA paper forms end in a download the owner signs and sends.
 * Thoroughbreds finish in Jockey Club Interactive Registration. Stayblz never submits.
 * A drawn signature is offered only when AQHA has said that form accepts one.
 * https://www.aqha.com/-/aqha-rolls-out-docusign
 */
export default function FilingWizard({
  horse,
  doc,
  registry,
  onClose,
  onSubmitted,
  onJcOpened,
}: {
  horse: HorseDetail;
  doc: RegistryForm;
  registry: string;
  onClose: () => void;
  onSubmitted: (status: "submitted", method: FilingMethod) => void;
  onJcOpened?: () => void;
}) {
  const photos = useRegistrationPhotos(horse.id);
  const steps = wizardSteps(doc, registry);
  const saved = loadDraft(horse.id, doc.key);
  const [index, setIndex] = useState(() => Math.min(saved?.index ?? 0, steps.length - 1));
  const [speed, setSpeed] = useState(saved?.speed ?? "");
  const [payment, setPayment] = useState<"" | "hand">(saved?.payment ?? "");
  const [answers, setAnswers] = useState<Record<string, string>>(saved?.answers ?? {});
  const [ir] = useState(saved?.ir ?? false);
  const [card, setCard] = useState({ number: "", expiry: "", cvc: "", name: "" });
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState("");
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [signedBytes, setSignedBytes] = useState<Uint8Array | null>(null);
  const [toast, setToast] = useState("");
  const [discardOpen, setDiscardOpen] = useState(false);
  const [roster, setRoster] = useState<{ who: string; signed: boolean }[]>([]);
  const [sendMethod, setSendMethod] = useState<"" | "email" | "mail">("");
  const jc = isJockeyClub(registry);
  const step = steps[index] ?? steps[0];
  const email = filingEmail(doc, registry);

  useEffect(() => {
    // Opening the wizard must not create a draft. The first save is the step after the first screen.
    if (index < 1) return;
    saveDraft(horse.id, doc.key, { index, speed, payment, answers, ir });
  }, [answers, doc.key, horse.id, index, ir, payment, speed]);

  const skipped = useRef("");
  useEffect(() => {
    const ready = step.id === "photos" && passedPhotos(photos) === 4;
    const confirmed = step.id === "markings" && photos.confirmed;
    const key = `${index}:${step.id}:${ready}:${confirmed}`;
    if (skipped.current === key || (!ready && !confirmed)) return;
    skipped.current = key;
    setIndex((current) => current + 1);
  }, [index, photos, step.id]);

  useEffect(() => {
    if (step.id !== "sign" || pdfBytes) return;
    void ensurePdf();
  }, [pdfBytes, step.id]);

  const draftStarted = index > 0 || draftHasWork(saved);

  function discardDraft() {
    clearDraft(horse.id, doc.key);
    resetRegistrationPhotos(horse.id);
    setIndex(0);
    setSpeed("");
    setPayment("");
    setAnswers({});
    setDiscardOpen(false);
  }

  function advance() {
    setIndex((current) => Math.min(steps.length - 1, current + 1));
  }

  function back() {
    setIndex((current) => {
      let next = current - 1;
      while (next >= 0 && autoSkip(steps[next], photos.confirmed, passedPhotos(photos) === 4)) next -= 1;
      return Math.max(0, next);
    });
  }

  async function addPhoto(angle: RegAngle, file: File) {
    const preview = URL.createObjectURL(file);
    patchRegistrationPhotos(horse.id, (current) => ({
      ...current,
      draw: "idle",
      drawToken: current.drawToken + 1,
      slots: { ...current.slots, [angle]: { preview, file, ok: false, issues: [], skipped: false, checking: true } },
    }));
    const result = await registryFilings.checkPhoto(horse.id, angle, file, file.type || "image/jpeg");
    const skipped = "skipped" in result && result.skipped;
    const issues = "issues" in result ? result.issues : [];
    const failed = "failed" in result;
    patchRegistrationPhotos(horse.id, (current) => ({
      ...current,
      aiOff: current.aiOff || skipped,
      slots: {
        ...current.slots,
        [angle]: { preview, file, ok: !failed && issues.length === 0, issues, skipped, checking: false },
      },
    }));
  }

  async function acceptMarkings() {
    const description = (photos.chart.description || describeMarkings(photos.chart)).trim();
    if (!description) return;
    try {
      const savedMarkings = await api.put<unknown>(`/api/my-horses/${horse.id}/markings/confirm`, {
        status: "confirmed",
        description,
        face: photos.chart.face,
        legs: photos.chart.legs,
        markings: { face: photos.chart.face, legs: photos.chart.legs, description },
      });
      const next = readMarkingsRecord(savedMarkings);
      patchRegistrationPhotos(horse.id, {
        confirmed: true,
        chart: next?.chart ?? { ...photos.chart, description },
        draft: next?.chart.description || description,
        svg: next?.svg || photos.svg,
      });
    } catch {
      patchRegistrationPhotos(horse.id, { confirmed: true, draft: description, chart: { ...photos.chart, description } });
    }
  }

  async function ensurePdf() {
    if (signedBytes) return signedBytes;
    if (pdfBytes) return pdfBytes;
    const res = await documentCenterApi.prefill(horse.id, doc.key);
    const type = res.headers.get("content-type") || "";
    if (!type.includes("pdf")) {
      setNote("This form is filed on the registry site. The values are ready to copy.");
      return null;
    }
    let bytes = new Uint8Array(await res.arrayBuffer());
    if (payment !== "hand" && card.number) bytes = await stampCard(bytes, card);
    setPdfBytes(bytes);
    return bytes;
  }

  async function sharePdf(stay = false) {
    const bytes = await ensurePdf();
    if (!bytes) return false;
    const file = pdfFile(bytes, doc.title);
    const text = `Please file the attached form for ${horse.name}. Stayblz does not submit it.`;
    const payload = { files: [file], title: `${horse.name} ${titleCase(doc.title)}`, text };
    if (navigator.canShare?.(payload)) {
      try {
        await navigator.share(payload);
        setNote("");
        if (!stay) advance();
        return true;
      } catch {
        return false;
      }
    }
    downloadBlob(file);
    setNote("Attach the PDF you just downloaded.");
    return false;
  }

  function downloadForInk() {
    void ensurePdf().then((bytes) => {
      if (!bytes) return;
      downloadBlob(pdfFile(bytes, doc.title));
    });
  }

  async function sharePhotos() {
    const files = REG_ANGLES.map((angle) => photos.slots[angle].file).filter((file): file is File => !!file);
    if (files.length && navigator.canShare?.({ files })) {
      await navigator.share({ files, title: `${horse.name} registration photos` });
      return;
    }
    for (const angle of REG_ANGLES) {
      const slot = photos.slots[angle];
      if (!slot.preview) continue;
      const link = document.createElement("a");
      link.href = slot.preview;
      link.download = `${horse.name}-${angle}.jpg`;
      link.click();
    }
  }

  async function submitted(method: FilingMethod) {
    await documentCenterApi.setStatus(horse.id, doc.key, { status: "submitted", method });
    onSubmitted("submitted", method);
    clearDraft(horse.id, doc.key);
    setToast(method === "mail" ? "Marked as mailed" : "Marked as sent");
    advance();
  }

  async function undoSend() {
    setToast("");
    await documentCenterApi.setStatus(horse.id, doc.key, { status: "downloaded" });
    const send = steps.findIndex((item) => item.id === "submitted");
    if (send >= 0) setIndex(send);
  }

  const total = Math.max(1, steps.length - 1);
  const place = Math.min(index + 1, total);
  const mail = doc.submission?.mailAddress || "";
  const checklist = [
    /transfer|corrected/i.test(doc.key) ? "Include the original Certificate of Registration." : "",
  ].filter((item): item is string => !!item);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return createPortal(
    <div className="fw gx-layer" data-theme={document.querySelector(".gx-shell")?.getAttribute("data-theme") === "dark" ? "dark" : "light"} role="dialog" aria-modal="true" aria-labelledby="fw-title">
      <header className="fw-bar">
        {index > 0 && step.id !== "done" ? (
          <button type="button" className="pdf-icon" aria-label="Back" onClick={back}><span aria-hidden="true">‹</span></button>
        ) : <span className="fw-icon-spacer" aria-hidden="true" />}
        <div>
          <p className="care-kicker">{jc ? "Jockey Club" : "AQHA"}</p>
          <h2 id="fw-title">{titleCase(doc.title)}</h2>
          <p className="fw-step"><span>Step {place} of {total}</span><span className="fw-step-name"> · {step.label}</span></p>
        </div>
        <button type="button" className="pdf-icon" aria-label="Close" onClick={onClose}><span aria-hidden="true">×</span></button>
      </header>
      <div className="fw-meter-wrap">
        <div className="fw-meter" aria-hidden="true"><span style={{ width: `${Math.min(100, (place / total) * 100)}%` }} /></div>
        <ol className="fw-progress" aria-label="Filing progress">
          {steps.filter((item) => item.id !== "done").map((item, itemIndex) => (
            <li key={`${item.id}-${item.label}`} className={itemIndex === index ? "is-now" : itemIndex < index ? "is-done" : ""}>{item.label}</li>
          ))}
        </ol>
      </div>
      <div className="fw-body gx-glass">
        {draftStarted && (
          <button type="button" className="cm-btn fw-discard" onClick={() => setDiscardOpen(true)}>Discard draft</button>
        )}
        <div key={`${step.id}-${step.label}`} className="fw-step-pane">
        {step.id === "photos" && <Photos photos={photos} onFile={addPhoto} />}
        {step.id === "markings" && <Markings photos={photos} horseId={horse.id} onAccept={() => void acceptMarkings()} />}
        {step.id === "details" && (
          <Details
            horse={horse}
            markings={photos.confirmed ? photos.draft : ""}
            onYes={advance}
          />
        )}
        {step.id === "field" && (
          <FieldQuestion
            label={step.field || step.label}
            certificate={!!step.certificate}
            value={answers[step.field || step.label] ?? ""}
            onChange={(value) => setAnswers((current) => ({ ...current, [step.field || step.label]: value }))}
            onNext={advance}
          />
        )}
        {step.id === "options" && <Options speed={speed} jc={jc} rush={doc.rush?.amountUsd} onChoose={(next) => { setSpeed(next); holdThen(advance); }} />}
        {step.id === "payment" && (
          <Payment
            card={card}
            chosen={payment}
            onCard={setCard}
            onHand={() => { setPayment("hand"); setCard({ number: "", expiry: "", cvc: "", name: "" }); holdThen(advance); }}
            onUse={() => { setPayment(""); holdThen(advance); }}
          />
        )}
        {step.id === "sign" && (
          <SignHere
            formKey={doc.key}
            bytes={pdfBytes}
            onInk={downloadForInk}
            onUploaded={advance}
            onStamped={setSignedBytes}
            onRoster={setRoster}
            onContinue={advance}
          />
        )}
        {step.id === "workspace" && (
          <JcWorkspace
            rows={copyRows(horse, photos.confirmed ? photos.draft : photos.chart.description, answers)}
            photos={photos}
            copied={copied}
            onCopy={setCopied}
            onSave={() => void sharePhotos()}
            onOpen={() => {
              const opened = openJockeyClubWindow();
              if (opened) onJcOpened?.();
              return !!opened;
            }}
          />
        )}
        {step.id === "submitted" && !jc && (
          <Send
            email={email}
            mail={mail}
            horse={horse}
            markings={photos.confirmed ? photos.draft : photos.chart.description}
            speed={speed}
            rush={doc.rush?.amountUsd}
            roster={roster}
            title={titleCase(doc.title)}
            checklist={checklist}
            note={note}
            method={sendMethod}
            onMethod={setSendMethod}
            onEmail={() => sharePdf(true)}
            onSent={(method) => void submitted(method)}
          />
        )}
        {step.id === "done" && <Done jc={jc} horseName={horse.name} toast={toast} onUndo={() => void undoSend()} onClose={onClose} />}
        </div>
      </div>
      {discardOpen && (
        <Modal label="Discard this draft?" role="alertdialog" className="modal-sm gx-glass" onClose={() => setDiscardOpen(false)}>
          <div className="dlg">
            <h2 className="dlg-title">Discard this draft?</h2>
            <p>This removes the filing started on this device. Nothing has been sent to the registry.</p>
            <div className="fw-actions">
              <button type="button" className="cm-btn cm-btn-primary" onClick={discardDraft}>Discard draft</button>
              <button type="button" className="cm-btn" onClick={() => setDiscardOpen(false)}>Keep it</button>
            </div>
          </div>
        </Modal>
      )}
    </div>,
    document.body,
  );
}

function autoSkip(step: WizardStep, markingsConfirmed: boolean, photosReady: boolean) {
  if (step.id === "photos") return photosReady;
  if (step.id === "markings") return markingsConfirmed;
  return false;
}

function Photos({ photos, onFile }: { photos: ReturnType<typeof useRegistrationPhotos>; onFile: (angle: RegAngle, file: File) => void }) {
  const done = REG_ANGLES.filter((angle) => photos.slots[angle].preview).length;
  return (
    <div className="fw-screen">
      <div className="fw-photo-head">
        <h3>Four photos</h3>
        <span className="fw-count" aria-label={`${done} of 4 photos`}>{done}/4</span>
      </div>
      <p className="care-note">Upload up to four at once. They land in order: Front, Rear, Left side, Right side. This step moves on when all four are in.</p>
      <div className="fw-photos">
        {REG_ANGLES.map((angle) => (
          <CameraTile key={angle} angle={angle} preview={photos.slots[angle].preview} busy={photos.slots[angle].checking} onFile={(file) => onFile(angle, file)} />
        ))}
      </div>
      <p className="care-note">Tap a tile only if a side is in the wrong place, or to use the camera.</p>
      <div className="fw-dock">
        <label className="cm-btn cm-btn-primary fw-library">
          Upload from library
          <input className="dc-file" type="file" accept="image/*" multiple aria-label="Upload from library" onChange={(event) => {
            const files = [...(event.target.files ?? [])].slice(0, 4);
            files.forEach((file, index) => onFile(REG_ANGLES[index], file));
            event.target.value = "";
          }} />
        </label>
      </div>
    </div>
  );
}

function CameraTile({ angle, preview, busy, onFile }: { angle: RegAngle; preview: string | null; busy: boolean; onFile: (file: File) => void }) {
  return (
    <label className={`fw-tile${preview ? " has-photo" : ""}`}>
      {preview ? <img src={preview} alt="" /> : <AngleGuide angle={angle} />}
      <strong>{ANGLE_LABEL[angle]}</strong>
      {busy && <small>Checking…</small>}
      {preview && <span className="fw-check" aria-hidden="true">✓</span>}
      <input className="dc-file" type="file" accept="image/*" capture="environment" aria-label={`${ANGLE_LABEL[angle]} photo`} onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) onFile(file);
        event.target.value = "";
      }} />
    </label>
  );
}

/** Side horse is the Tabler outline. Front and rear are their own views, and every tile gets a direction badge. */
function AngleGuide({ angle }: { angle: RegAngle }) {
  return (
    <span className="fw-angle">
      {angle === "front" ? <FrontHorse /> : angle === "rear" ? <RearHorse /> : <SideHorse flip={angle === "right"} />}
      <AngleBadge angle={angle} />
    </span>
  );
}

function SideHorse({ flip }: { flip: boolean }) {
  return (
    <svg className="fw-guide is-line" viewBox="0 0 24 24" aria-hidden="true" style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M7 10l-.85 8.507a1.357 1.357 0 0 0 1.35 1.493h.146a2 2 0 0 0 1.857 -1.257l.994 -2.486a2 2 0 0 1 1.857 -1.257h1.292a2 2 0 0 1 1.857 1.257l.994 2.486a2 2 0 0 0 1.857 1.257h.146a1.37 1.37 0 0 0 1.364 -1.494l-.864 -9.506h-8c0 -3 -3 -5 -6 -5l-3 6l2 2l3 -2" />
      <path d="M22 14v-2a3 3 0 0 0 -3 -3" />
    </svg>
  );
}

function FrontHorse() {
  return (
    <svg className="fw-guide is-line" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 9 9.2 3.5 11.5 8" />
      <path d="M16 9 14.8 3.5 12.5 8" />
      <ellipse cx="12" cy="11" rx="3.6" ry="3" />
      <path d="M9.2 13.2c.8 1.4 1.6 2 2.8 2s2-.6 2.8-2" />
      <path d="M8.5 14.5 7 21" />
      <path d="M15.5 14.5 17 21" />
      <path d="M10 14.2h4" />
    </svg>
  );
}

function RearHorse() {
  return (
    <svg className="fw-guide is-line" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3.5c1.6 2.2 1.4 4.4.2 6.2" />
      <ellipse cx="12" cy="12" rx="5" ry="3.4" />
      <path d="M8 14.8 6.8 21" />
      <path d="M16 14.8 17.2 21" />
      <path d="M10.5 12.2h3" />
    </svg>
  );
}

function AngleBadge({ angle }: { angle: RegAngle }) {
  const arrow = angle === "left"
    ? "M34 10H24M27 7l-4 3 4 3"
    : angle === "right"
      ? "M24 10h10M31 7l4 3-4 3"
      : angle === "front"
        ? "M29 6v10M26 13l3 4 3-4"
        : "M29 16V6M26 9l3-4 3 4";
  return (
    <svg className="fw-angle-badge" viewBox="0 0 40 20" aria-hidden="true">
      <path d="M1 10s3.2-6 9-6 9 6 9 6-3.2 6-9 6-9-6-9-6z" />
      <circle cx="10" cy="10" r="2" />
      <path d={arrow} />
    </svg>
  );
}

function Markings({ photos, horseId, onAccept }: { photos: ReturnType<typeof useRegistrationPhotos>; horseId: string; onAccept: () => void }) {
  const [leg, setLeg] = useState<LegName>("leftFore");
  const typed = photos.aiOff || !photos.svg;
  const ready = !!describeMarkings(photos.chart).trim() || !!photos.chart.description.trim();
  function write(chart: HorseMarkings) {
    const description = chart.description.trim() || describeMarkings(chart);
    patchRegistrationPhotos(horseId, { chart: { ...chart, description }, draft: description, confirmed: false });
  }
  function toggleFace(mark: FaceMark | "none") {
    const face = mark === "none" ? [] : photos.chart.face.includes(mark) ? photos.chart.face.filter((item) => item !== mark) : [...photos.chart.face, mark];
    write({ ...photos.chart, face });
  }
  function chooseLeg(mark: LegMark) {
    write({ ...photos.chart, legs: { ...photos.chart.legs, [leg]: mark } });
  }
  return (
    <div className="fw-screen">
      <h3>{typed ? "Mark the white markings" : "Markings drawn by AI"}</h3>
      {typed ? <p className="care-note">AI drawing is coming. Tap the white marks you see. Nothing is confirmed until you say it looks right.</p> : <p className="care-note">Check the drawing, then say if it looks right.</p>}
      {!typed && photos.svg && <img className="dc-outline" alt="Horse outline with drawn markings" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(photos.svg)}`} />}
      <div className="dc-mark-row">
        <span id="fw-face">Face</span>
        <div className="dc-chips" role="group" aria-labelledby="fw-face">
          <button type="button" aria-pressed={photos.chart.face.length === 0} onClick={() => toggleFace("none")}>None</button>
          {FACE_MARKS.map((mark) => (
            <button key={mark} type="button" aria-pressed={photos.chart.face.includes(mark)} onClick={() => toggleFace(mark)}>{FACE_LABEL[mark]}</button>
          ))}
        </div>
      </div>
      <p className="fw-leg-label" id="fw-leg-label">{LEG_NAME[leg]} marking</p>
      <div className="fw-legs" role="group" aria-labelledby="fw-leg-label">
        {LEGS.map((name) => (
          <button key={name} type="button" aria-pressed={leg === name} onClick={() => setLeg(name)}>
            <strong>{LEG_NAME[name]}</strong>
            <small>{LEG_LABEL[photos.chart.legs[name]]}</small>
          </button>
        ))}
      </div>
      <p className="fw-leg-label">White on {LEG_NAME[leg].toLowerCase()}</p>
      <div className="dc-chips" role="group" aria-label={`White on ${LEG_NAME[leg]}`}>
        {LEG_MARKS.map((mark) => (
          <button key={mark} type="button" aria-pressed={photos.chart.legs[leg] === mark} onClick={() => chooseLeg(mark)}>{LEG_LABEL[mark]}</button>
        ))}
      </div>
      <label className="dc-field">
        <span>Notes</span>
        <textarea rows={2} value={photos.chart.description} onChange={(event) => write({ ...photos.chart, description: event.target.value })} />
      </label>
      <div className="fw-dock">
        <button type="button" className="cm-btn cm-btn-primary fw-primary" disabled={!ready} onClick={onAccept}>Looks right</button>
      </div>
    </div>
  );
}

function Details({
  horse,
  markings,
  speed,
  jc,
  rush,
  onYes,
  onSpeed,
}: {
  horse: HorseDetail;
  markings: string;
  speed?: "" | "regular" | "rush";
  jc?: boolean;
  rush?: number;
  onYes: () => void;
  onSpeed?: (speed: "regular" | "rush") => void;
}) {
  const rows = [
    ["Horse", horse.name],
    ["Color", horse.color],
    ["Sire", horse.sire],
    ["Dam", horse.dam],
    ["Foaled", horse.foaledYear ? String(horse.foaledYear) : ""],
    ["Markings", markings],
  ].filter(([, value]) => value);
  const combined = speed !== undefined && onSpeed;
  return (
    <div className="fw-screen">
      <h3>Does this look right?</h3>
      <ul className="fw-summary">
        {rows.map(([label, value]) => <li key={label}><span>{label}</span><strong>{value}</strong></li>)}
      </ul>
      {combined ? (
        <div className="fw-dock">
          <p className="care-note">Choose a speed. Nothing is selected until you tap.</p>
          <div className="fw-choice">
            <button type="button" className="fw-card" aria-pressed={speed === "regular"} onClick={() => onSpeed("regular")}><strong>Regular</strong><small>Standard handling</small></button>
            <button type="button" className="fw-card" aria-pressed={speed === "rush"} onClick={() => onSpeed("rush")}>
              <strong>Rush</strong>
              <small>{jc ? "Check the current fee" : rush ? `Extra $${rush}` : "Extra $100"}</small>
            </button>
          </div>
        </div>
      ) : (
        <div className="fw-dock">
          <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={onYes}>Looks right</button>
        </div>
      )}
    </div>
  );
}

function FieldQuestion({ label, certificate, value, onChange, onNext }: { label: string; certificate: boolean; value: string; onChange: (value: string) => void; onNext: () => void }) {
  const kind = fieldInput(label);
  return (
    <div className="fw-screen">
      <h3>{label}</h3>
      {certificate ? (
        <p>This stays on the breeder's certificate. Stayblz doesn't change it.</p>
      ) : kind === "date" ? (
        <GlassDate label={label} value={value} onChange={onChange} />
      ) : (
        <label className="dc-field">
          <span>{label}</span>
          <input
            value={value}
            type={/email/i.test(label) ? "email" : "text"}
            inputMode={kind === "member" ? "numeric" : /email/i.test(label) ? "email" : "text"}
            autoComplete={/email/i.test(label) ? "email" : /phone/i.test(label) ? "tel" : "off"}
            onChange={(event) => onChange(event.target.value)}
          />
        </label>
      )}
      <div className="fw-dock">
        <button type="button" className="cm-btn cm-btn-primary fw-primary" disabled={!certificate && !value.trim()} onClick={onNext}>Next</button>
      </div>
    </div>
  );
}

function Options({ speed, jc, rush, onChoose }: { speed: "" | "regular" | "rush"; jc: boolean; rush?: number; onChoose: (speed: "regular" | "rush") => void }) {
  return (
    <div className="fw-screen">
      <h3>How fast should it go?</h3>
      <p className="care-note">Tap one. It moves on by itself. Nothing is checked until you choose.</p>
      <div className="fw-choice fw-dock">
        <button type="button" className="fw-card" aria-pressed={speed === "regular"} onClick={() => onChoose("regular")}><strong>Regular</strong><small>Standard handling</small></button>
        <button type="button" className="fw-card" aria-pressed={speed === "rush"} onClick={() => onChoose("rush")}>
          <strong>Rush</strong>
          <small>{jc ? "Check the current fee" : rush ? `Extra $${rush}` : "Extra $100"}</small>
        </button>
      </div>
      {jc && <a className="cm-btn" href={JOCKEY_CLUB_IR} target="_blank" rel="noreferrer">Check current fee</a>}
    </div>
  );
}

function Payment({
  card,
  chosen,
  onCard,
  onHand,
  onUse,
}: {
  card: { number: string; expiry: string; cvc: string; name: string };
  chosen: "" | "hand";
  onCard: (card: { number: string; expiry: string; cvc: string; name: string }) => void;
  onHand: () => void;
  onUse: () => void;
}) {
  const ready = card.number.replace(/\s/g, "").length >= 12 && card.expiry.trim().length >= 4 && card.cvc.trim().length >= 3 && card.name.trim();
  return (
    <div className="fw-screen">
      <h3>How will you pay?</h3>
      <p className="care-note">Stayblz doesn't keep a card. A number is written only onto this PDF in your browser.</p>
      <label className="dc-field"><span>Name on card</span><input value={card.name} autoComplete="cc-name" onChange={(event) => onCard({ ...card, name: event.target.value })} /></label>
      <label className="dc-field"><span>Card number</span><input value={card.number} inputMode="numeric" autoComplete="cc-number" onChange={(event) => onCard({ ...card, number: formatCardNumber(event.target.value) })} /></label>
      <div className="fw-pay-row">
        <label className="dc-field"><span>Expiry</span><input value={card.expiry} inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY" onChange={(event) => onCard({ ...card, expiry: formatExpiry(event.target.value) })} /></label>
        <label className="dc-field"><span>CVC</span><input value={card.cvc} inputMode="numeric" autoComplete="cc-csc" onChange={(event) => onCard({ ...card, cvc: event.target.value.replace(/\D/g, "").slice(0, 4) })} /></label>
      </div>
      <div className="fw-dock">
        <button type="button" className="fw-card" aria-pressed={chosen === "hand"} onClick={onHand}><strong>I'll write it by hand</strong><small>Leave the card boxes blank</small></button>
        <button type="button" className="cm-btn cm-btn-primary fw-primary" disabled={!ready} onClick={onUse}>Use this card on the PDF</button>
      </div>
    </div>
  );
}

function JcWorkspace({
  rows,
  photos,
  copied,
  onCopy,
  onSave,
  onOpen,
}: {
  rows: { label: string; value: string }[];
  photos: ReturnType<typeof useRegistrationPhotos>;
  copied: string;
  onCopy: (label: string) => void;
  onSave: () => void;
  onOpen: () => boolean;
}) {
  const [mode, setMode] = useState(jcSurface);
  const [blocked, setBlocked] = useState(false);
  const markings = rows.find((row) => row.label === "Markings")?.value ?? "";
  useEffect(() => {
    const media = window.matchMedia("(max-width: 800px)");
    const sync = () => setMode(jcSurface());
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return (
    <div className={`fw-screen jc-split is-${mode}${blocked ? " is-blocked" : ""}`} data-jc={blocked ? "blocked" : "ready"}>
      <div className="jc-pane jc-fallback gx-glass">
        <h3>Open Interactive Registration</h3>
        {blocked ? (
          <p role="status">The window was blocked. Copy the values, then open Interactive Registration in this browser.</p>
        ) : (
          <p>{mode === "phone" ? "Opens in the browser. Your values stay here." : "Opens in its own window, beside Stayblz."}</p>
        )}
        <p className="care-note">You sign in at The Jockey Club. Stayblz does not submit this form. Confirm from this horse's documents after you have submitted it.</p>
        <button type="button" className="cm-btn cm-btn-primary jc-open" onClick={() => setBlocked(!onOpen())}>Open Interactive Registration</button>
      </div>
      <section className="jc-tools">
        <h3>Copy values if you need them</h3>
        <div className="dc-chips" role="group" aria-label="Copy values">
          {rows.filter((row) => row.value).map((row) => (
            <button key={row.label} type="button" aria-pressed={copied === row.label} onClick={() => { void navigator.clipboard.writeText(row.value).then(() => onCopy(row.label)); }}>
              {copied === row.label ? "Copied" : "Copy"} {row.label}: {row.value}
            </button>
          ))}
        </div>
        <h3>Photos and markings</h3>
        <div className="jc-thumbs">
          {REG_ANGLES.map((angle) => (
            <figure key={angle} className="jc-thumb">
              {photos.slots[angle].preview ? <img src={photos.slots[angle].preview!} alt="" /> : (
                <span className="jc-add">
                  <AngleGuide angle={angle} />
                  Add photo
                </span>
              )}
              <figcaption>{ANGLE_LABEL[angle]}</figcaption>
            </figure>
          ))}
        </div>
        <p>{markings || "No confirmed markings yet."}</p>
        <button type="button" className="cm-btn" onClick={onSave}>Save photos to my phone</button>
        <button type="button" className="cm-btn" disabled={!markings} onClick={() => { if (markings) void navigator.clipboard.writeText(markings).then(() => onCopy("markings")); }}>{copied === "markings" ? "Copied" : "Copy markings"}</button>
      </section>
    </div>
  );
}

function Send({
  email,
  mail,
  horse,
  markings,
  speed,
  rush,
  roster,
  title,
  checklist,
  note,
  method,
  onMethod,
  onEmail,
  onSent,
}: {
  email: string | null;
  mail: string;
  horse: HorseDetail;
  markings: string;
  speed: "" | "regular" | "rush";
  rush?: number;
  roster: { who: string; signed: boolean }[];
  title: string;
  checklist: string[];
  note: string;
  method: "" | "email" | "mail";
  onMethod: (method: "" | "email" | "mail") => void;
  onEmail: () => Promise<boolean>;
  onSent: (method: FilingMethod) => void;
}) {
  const horseName = horse.name;
  const fee = speed === "rush" ? (rush ? `Rush · extra $${rush}` : "Rush") : "Regular";
  const unsigned = roster.filter((row) => !row.signed).map((row) => row.who);
  const still = unsigned.length ? unsigned.join(", ") : roster.length ? "Everyone has signed" : "Mare owner at foaling, stallion owner, buyer";
  const [needConfirm, setNeedConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const subject = encodeURIComponent(`${horseName} ${title}`);
  const body = encodeURIComponent("Stayblz does not submit this form.");
  async function chooseEmail() {
    if (busy) return;
    onMethod("email");
    setBusy(true);
    await pause(200);
    const ok = await onEmail();
    if (ok) onSent("email");
    else setNeedConfirm(true);
    setBusy(false);
  }
  async function chooseMail() {
    if (busy) return;
    onMethod("mail");
    setBusy(true);
    await pause(200);
    onSent("mail");
  }
  return (
    <div className="fw-screen">
      <h3>Send it yourself</h3>
      <p>Stayblz never submits this form. Tap email or mail.</p>
      <ul className="fw-summary fw-packet">
        <li><span>Horse</span><strong>{horse.name}</strong></li>
        <li><span>Sire / dam</span><strong>{[horse.sire, horse.dam].filter(Boolean).join(" / ") || "Not listed"}</strong></li>
        <li><span>Color</span><strong>{horse.color || "Not listed"}</strong></li>
        <li><span>Markings</span><strong>{markings || "None noted"}</strong></li>
        <li><span>Speed and fee</span><strong>{fee}</strong></li>
        <li><span>Still to sign</span><strong>{still}</strong></li>
        <li><span>Attached</span><strong>Signed form</strong></li>
      </ul>
      <div className="fw-dock">
        <div className="fw-choice" role="group" aria-label="How to send it">
          {email && <button type="button" className="fw-card" aria-pressed={method === "email"} onClick={() => void chooseEmail()}><strong>Email</strong><small>{email}</small></button>}
          {mail && <button type="button" className="fw-card" aria-pressed={method === "mail"} onClick={() => void chooseMail()}><strong>Mark as mailed</strong><small>{mail}</small></button>}
        </div>
      </div>
      {checklist.length > 0 && <ul className="fw-summary">{checklist.map((item) => <li key={item}><span>{item}</span></li>)}</ul>}
      {needConfirm && (
        <>
          {note && <p role="status">{note}</p>}
          {email && <a className="cm-btn" href={`mailto:${email}?subject=${subject}&body=${body}`}>Open email</a>}
          <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={() => onSent("email")}>I sent it</button>
        </>
      )}
    </div>
  );
}

function formatCardNumber(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

function formatExpiry(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  if (digits.length < 3) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

function Done({ jc, horseName, toast, onUndo, onClose }: { jc: boolean; horseName: string; toast: string; onUndo: () => void; onClose: () => void }) {
  return (
    <div className="fw-screen">
      <h3>You sent {horseName}'s form</h3>
      <p>{jc ? "The Jockey Club has it only if you submitted it in Interactive Registration." : "The registry has it only if you mailed or emailed it yourself."}</p>
      <p>Next: watch for their reply. Stayblz does not show the form as verified.</p>
      {toast && (
        <div className="fw-toast gx-glass" role="status">
          <p>{toast}</p>
          <button type="button" className="cm-btn" onClick={onUndo}>Undo</button>
        </div>
      )}
      <div className="fw-dock">
        <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}

function HyphenBreaks({ value }: { value: string }) {
  const parts = value.split("-");
  return parts.map((part, index) => (
    <span key={`${index}-${part}`}>
      {index > 0 ? "-" : null}
      {part}
      {index < parts.length - 1 ? <wbr /> : null}
    </span>
  ));
}

function AddressText({ address }: { address: string }) {
  const at = address.lastIndexOf("@");
  const head = at > 0 ? address.slice(0, at) : address;
  const tail = at > 0 ? address.slice(at) : "";
  return (
    <span className="jc-address-text" title={address}>
      <span className="is-head"><HyphenBreaks value={head} /></span>
      {tail && <span className="is-tail">{tail}</span>}
    </span>
  );
}

function CopyIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5 9.5 17 19 7" />
    </svg>
  );
}

function holdThen(run: () => void) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.setTimeout(run, reduce ? 0 : 160);
}

function pause(ms: number) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return new Promise((resolve) => window.setTimeout(resolve, reduce ? 0 : Math.min(160, ms)));
}

const TEMPLATES = [
  ["Registration status", "Please tell me the registration status of this horse and whether anything else is needed."],
  ["Photo resubmission", "I need to send the identification photos again. Please tell me what to resubmit."],
  ["Name claim", "I want to ask about the name claim for this horse."],
] as const;

type JcNote = { id: string; subject: string; body: string; at: string };

export function JockeyClubMessages({ horse }: { horse: HorseDetail }) {
  const storage = `stayblz.jc-mail.${horse.id}`;
  const [notes, setNotes] = useState<JcNote[]>(() => {
    try {
      const raw = localStorage.getItem(storage);
      return raw ? (JSON.parse(raw) as JcNote[]) : [];
    } catch {
      return [];
    }
  });
  const [address, setAddress] = useState("");
  const [copied, setCopied] = useState(false);
  const [soon, setSoon] = useState(false);
  const [body, setBody] = useState("");
  const [template, setTemplate] = useState("");
  const id = horse.registrationNumber || "";
  const subject = `Re: ${horse.name} / ${id || "foal id unknown"}`;
  useEffect(() => {
    let live = true;
    api.get<{ address?: string }>(`/api/my-horses/${horse.id}/registry-inbox`).then((row) => {
      if (!live) return;
      if (row.address) setAddress(row.address);
      else setSoon(true);
    }).catch(() => live && setSoon(true));
    return () => {
      live = false;
    };
  }, [horse.id]);
  function send() {
    const text = body.trim();
    if (!text) return;
    const note = { id: `${Date.now()}`, subject, body: text, at: new Date().toISOString() };
    const next = [note, ...notes];
    setNotes(next);
    localStorage.setItem(storage, JSON.stringify(next));
    const link = document.createElement("a");
    link.href = `mailto:inquiries@jockeyclub.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    link.click();
    setBody("");
  }
  return (
    <section className="jc-mail gx-glass" aria-labelledby="jc-mail-title">
      <h3 id="jc-mail-title">Jockey Club messages</h3>
      <p className="care-note">This opens your own email to inquiries@jockeyclub.com. Stayblz does not send it.</p>
      {address ? (
        <div className="jc-forward">
          <p>Forward their reply to this address and it shows on this horse.</p>
          <div className="jc-address gx-glass">
            <AddressText address={address} />
            {copied && <span className="jc-copied" role="status">Copied</span>}
            <button
              type="button"
              className="jc-copy"
              aria-label={copied ? "Copied" : "Copy address"}
              onClick={() => {
                void navigator.clipboard.writeText(address).then(() => setCopied(true), () => setCopied(false));
              }}
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
            </button>
          </div>
        </div>
      ) : soon ? <p>A private forward address is coming soon. The horse needs <code>GET /api/my-horses/:id/registry-inbox</code> from the breed-confirmation inbox (<code>reg-&lt;token&gt;@stayblz-app.com</code>).</p> : <p role="status">Looking up the forward address…</p>}
      <div className="dc-chips" role="group" aria-label="Suggested questions">
        {TEMPLATES.map(([label, text]) => (
          <button key={label} type="button" aria-pressed={template === label} onClick={() => { setTemplate(label); setBody(text); }}>{label}</button>
        ))}
      </div>
      <label className="dc-field">
        <span>Question</span>
        <textarea rows={4} value={body} onChange={(event) => setBody(event.target.value)} />
      </label>
      <button type="button" className="cm-btn cm-btn-primary" disabled={!body.trim()} onClick={send}>Send</button>
      <ol className="jc-thread">
        {notes.map((note) => <li key={note.id}><strong>{note.subject}</strong><p>{note.body}</p></li>)}
        {!notes.length && <li>No messages yet.</li>}
      </ol>
    </section>
  );
}

function pdfFile(bytes: Uint8Array, title: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy], `${title}.pdf`, { type: "application/pdf" });
}

function downloadBlob(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(url);
}

async function stampCard(bytes: Uint8Array, card: { number: string; expiry: string; cvc: string; name: string }) {
  const { PDFDocument, PDFTextField } = await import("pdf-lib");
  const pdf = await PDFDocument.load(bytes);
  const form = pdf.getForm();
  const write: [RegExp, string][] = [
    [/cardholder|name on card/i, card.name],
    [/card\s*number/i, card.number],
    [/exp/i, card.expiry],
    [/cvv|cvc|security code/i, card.cvc],
  ];
  for (const field of form.getFields()) {
    if (!(field instanceof PDFTextField)) continue;
    const match = write.find(([pattern]) => pattern.test(field.getName()));
    if (match) field.setText(match[1].slice(0, 32));
  }
  return new Uint8Array(await pdf.save());
}
