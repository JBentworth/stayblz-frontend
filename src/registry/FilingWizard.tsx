import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../api";
import type { HorseDetail } from "../components/community/api";
import { documentCenterApi, titleCase, type FilingMethod, type RegistryForm } from "./documentCenterApi";
import { GlassDate } from "./DocumentCenter";
import {
  JOCKEY_CLUB_IR,
  clearDraft,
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
} from "./filingWizard";
import { registryFilings } from "./api";
import {
  REG_ANGLES,
  describeMarkings,
  passedPhotos,
  patchRegistrationPhotos,
  readMarkingsRecord,
  useRegistrationPhotos,
  type RegAngle,
} from "./registrationPhotoStore";

const ANGLE_LABEL = { front: "Front", rear: "Rear", left: "Left side", right: "Right side" } as const;

/**
 * One decision per screen. AQHA paper forms end in a download the owner signs and sends.
 * Thoroughbreds finish in Jockey Club Interactive Registration. Stayblz never submits.
 * AQHA's DocuSign program is a form AQHA sends when a signature was left off. It is not
 * guidance that a signature drawn on the PDF is accepted, so this flow does not offer one.
 * https://www.aqha.com/-/aqha-rolls-out-docusign
 */
export default function FilingWizard({
  horse,
  doc,
  registry,
  onClose,
  onSubmitted,
}: {
  horse: HorseDetail;
  doc: RegistryForm;
  registry: string;
  onClose: () => void;
  onSubmitted: (status: "submitted", method: FilingMethod) => void;
}) {
  const photos = useRegistrationPhotos(horse.id);
  const steps = wizardSteps(doc, registry);
  const saved = loadDraft(horse.id, doc.key);
  const [index, setIndex] = useState(() => Math.min(saved?.index ?? 0, steps.length - 1));
  const [speed, setSpeed] = useState(saved?.speed ?? "");
  const [payment, setPayment] = useState<"" | "hand">(saved?.payment ?? "");
  const [answers, setAnswers] = useState<Record<string, string>>(saved?.answers ?? {});
  const [ir, setIr] = useState(saved?.ir ?? false);
  const [card, setCard] = useState({ number: "", expiry: "", cvc: "", name: "" });
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState("");
  const jc = isJockeyClub(registry);
  const step = steps[index] ?? steps[0];
  const email = filingEmail(doc, registry);

  useEffect(() => {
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

  async function sharePdf() {
    const res = await documentCenterApi.prefill(horse.id, doc.key);
    const type = res.headers.get("content-type") || "";
    if (!type.includes("pdf")) {
      setNote("This form is filed on the registry site. The values are ready to copy.");
      return;
    }
    let bytes = new Uint8Array(await res.arrayBuffer());
    if (payment !== "hand" && card.number) bytes = await stampCard(bytes, card);
    const file = new File([bytes], `${doc.title}.pdf`, { type: "application/pdf" });
    const text = `Please file the attached form for ${horse.name}. Stayblz does not submit it.`;
    const payload = { files: [file], title: `${horse.name} ${titleCase(doc.title)}`, text };
    if (navigator.canShare?.(payload)) {
      await navigator.share(payload);
      advance();
      return;
    }
    downloadBlob(file);
    setNote("Attach the PDF you just downloaded.");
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
    advance();
  }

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
        <div>
          <p className="care-kicker">{jc ? "Jockey Club" : "AQHA"}</p>
          <h2 id="fw-title">{titleCase(doc.title)}</h2>
        </div>
        <button type="button" className="cm-btn" onClick={onClose}>Close</button>
      </header>
      <ol className="fw-progress" aria-label="Filing progress">
        {steps.filter((item) => item.id !== "done").map((item, itemIndex) => (
          <li key={`${item.id}-${item.label}`} className={itemIndex === index ? "is-now" : itemIndex < index ? "is-done" : ""}>{item.label}</li>
        ))}
      </ol>
      <div className="fw-body gx-glass">
        <p className="fw-step">Step {Math.min(index + 1, steps.length)} of {steps.length - 1}</p>
        {step.id === "photos" && <Photos photos={photos} onFile={addPhoto} />}
        {step.id === "markings" && <Markings photos={photos} onAccept={() => void acceptMarkings()} onChange={(description) => patchRegistrationPhotos(horse.id, { chart: { ...photos.chart, description }, draft: description, confirmed: false })} />}
        {step.id === "details" && <Details horse={horse} markings={photos.confirmed ? photos.draft : ""} onYes={advance} />}
        {step.id === "field" && (
          <FieldQuestion
            label={step.field || step.label}
            certificate={!!step.certificate}
            value={answers[step.field || step.label] ?? ""}
            onChange={(value) => setAnswers((current) => ({ ...current, [step.field || step.label]: value }))}
            onNext={advance}
          />
        )}
        {step.id === "options" && <Options jc={jc} rush={doc.rush?.amountUsd} onChoose={(next) => { setSpeed(next); advance(); }} />}
        {step.id === "payment" && (
          <Payment
            card={card}
            onCard={setCard}
            onHand={() => { setPayment("hand"); setCard({ number: "", expiry: "", cvc: "", name: "" }); advance(); }}
            onUse={() => { setPayment(""); advance(); }}
          />
        )}
        {step.id === "sign" && <Sign onDownload={() => void sharePdf()} onSigned={advance} note={note} />}
        {step.id === "ir" && <IrAccount onYes={() => { setIr(true); advance(); }} />}
        {step.id === "workspace" && (
          <JcWorkspace
            rows={copyRows(horse, photos.confirmed ? photos.draft : photos.chart.description, answers)}
            photos={photos}
            copied={copied}
            onCopy={setCopied}
            onSave={() => void sharePhotos()}
            onSubmitted={() => void submitted("online")}
          />
        )}
        {step.id === "submitted" && !jc && (
          <Send
            email={email}
            mail={mail}
            horseName={horse.name}
            title={titleCase(doc.title)}
            checklist={checklist}
            note={note}
            onEmail={() => void sharePdf()}
            onSent={(method) => void submitted(method)}
          />
        )}
        {step.id === "done" && <Done jc={jc} horseName={horse.name} onClose={onClose} />}
      </div>
      {index > 0 && step.id !== "done" && (
        <footer className="fw-bar">
          <button type="button" className="cm-btn" onClick={back}>Back</button>
        </footer>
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
  const [live, setLive] = useState<RegAngle | null>(null);
  return (
    <div className="fw-screen">
      <h3>Four photos</h3>
      <p className="care-note">Clean horse, plain background, whole body in frame.</p>
      <div className="fw-photos">
        {REG_ANGLES.map((angle) => (
          <CameraTile key={angle} angle={angle} preview={photos.slots[angle].preview} busy={photos.slots[angle].checking} onOpen={() => setLive(angle)} onFile={(file) => onFile(angle, file)} />
        ))}
      </div>
      {live && <Viewfinder angle={live} onClose={() => setLive(null)} onShot={(file) => { onFile(live, file); setLive(null); }} />}
    </div>
  );
}

function CameraTile({ angle, preview, busy, onOpen, onFile }: { angle: RegAngle; preview: string | null; busy: boolean; onOpen: () => void; onFile: (file: File) => void }) {
  return (
    <div className={`fw-camera${preview ? " has-photo" : ""}`}>
      {preview ? <img src={preview} alt="" /> : <span aria-hidden="true">Camera</span>}
      <strong>{ANGLE_LABEL[angle]}</strong>
      {busy && <small>Checking…</small>}
      <button type="button" className="cm-btn" onClick={onOpen}>{preview ? "Retake" : "Use camera"}</button>
      <label className="cm-btn">
        Choose a photo
        <input className="dc-file" type="file" accept="image/*" capture="environment" aria-label={`${ANGLE_LABEL[angle]} photo`} onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.target.value = "";
        }} />
      </label>
    </div>
  );
}

function Viewfinder({ angle, onClose, onShot }: { angle: RegAngle; onClose: () => void; onShot: (file: File) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let stream: MediaStream | null = null;
    let live = true;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment" }, audio: false }).then((next) => {
      if (!live) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = next;
      if (videoRef.current) videoRef.current.srcObject = next;
    }).catch(() => live && setError("The camera needs permission. Choose a photo instead."));
    return () => {
      live = false;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);
  function shutter() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      onShot(new File([blob], `${angle}.jpg`, { type: "image/jpeg" }));
    }, "image/jpeg", 0.92);
  }
  return (
    <div className="fw-finder" role="dialog" aria-label={`${ANGLE_LABEL[angle]} camera`}>
      <video ref={videoRef} autoPlay playsInline muted />
      {error && <p role="status">{error}</p>}
      <div className="fw-finder-bar">
        <button type="button" className="cm-btn" onClick={onClose}>Close</button>
        <button type="button" className="cm-btn cm-btn-primary" onClick={shutter}>Take photo</button>
      </div>
    </div>
  );
}

function Markings({ photos, onAccept, onChange }: { photos: ReturnType<typeof useRegistrationPhotos>; onAccept: () => void; onChange: (value: string) => void }) {
  const [fix, setFix] = useState(false);
  const typed = photos.aiOff || !photos.svg;
  return (
    <div className="fw-screen">
      <h3>{typed ? "AI markings coming soon" : "Markings drawn by AI"}</h3>
      {!typed && photos.svg && <img className="dc-outline" alt="Horse outline with drawn markings" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(photos.svg)}`} />}
      <p>{photos.chart.description || "Describe the white markings."}</p>
      {typed && (
        <label className="dc-field">
          <span>Markings</span>
          <textarea rows={3} value={photos.chart.description} onChange={(event) => onChange(event.target.value)} />
        </label>
      )}
      {fix && !typed && (
        <label className="dc-field">
          <span>Fix the description</span>
          <textarea rows={3} value={photos.chart.description} onChange={(event) => onChange(event.target.value)} />
        </label>
      )}
      <div className="fw-actions">
        {!typed && <button type="button" className="cm-btn" onClick={() => setFix(true)}>Fix it</button>}
        <button type="button" className="cm-btn cm-btn-primary fw-primary" disabled={!photos.chart.description.trim()} onClick={onAccept}>Looks right</button>
      </div>
    </div>
  );
}

function Details({ horse, markings, onYes }: { horse: HorseDetail; markings: string; onYes: () => void }) {
  const rows = [
    ["Horse", horse.name],
    ["Color", horse.color],
    ["Sire", horse.sire],
    ["Dam", horse.dam],
    ["Foaled", horse.foaledYear ? String(horse.foaledYear) : ""],
    ["Markings", markings],
  ].filter(([, value]) => value);
  return (
    <div className="fw-screen">
      <h3>Does this look right?</h3>
      <ul className="fw-summary">
        {rows.map(([label, value]) => <li key={label}><span>{label}</span><strong>{value}</strong></li>)}
      </ul>
      <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={onYes}>Looks right</button>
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
      <button type="button" className="cm-btn cm-btn-primary fw-primary" disabled={!certificate && !value.trim()} onClick={onNext}>Next</button>
    </div>
  );
}

function Options({ jc, rush, onChoose }: { jc: boolean; rush?: number; onChoose: (speed: "regular" | "rush") => void }) {
  return (
    <div className="fw-screen">
      <h3>How fast should it go?</h3>
      <div className="fw-choice">
        <button type="button" className="fw-card" onClick={() => onChoose("regular")}><strong>Regular</strong><small>Standard handling</small></button>
        <button type="button" className="fw-card" onClick={() => onChoose("rush")}>
          <strong>Rush</strong>
          <small>{jc ? "Check current fee" : rush ? `Extra $${rush}` : "Extra $100"}</small>
        </button>
      </div>
      {jc && <a className="cm-btn" href={JOCKEY_CLUB_IR} target="_blank" rel="noreferrer">Check current fee</a>}
      <p className="care-note">Fee and mail-speed boxes stay unchecked until you choose.</p>
    </div>
  );
}

function Payment({
  card,
  onCard,
  onHand,
  onUse,
}: {
  card: { number: string; expiry: string; cvc: string; name: string };
  onCard: (card: { number: string; expiry: string; cvc: string; name: string }) => void;
  onHand: () => void;
  onUse: () => void;
}) {
  const ready = card.number.replace(/\s/g, "").length >= 12 && card.expiry.trim() && card.cvc.trim() && card.name.trim();
  return (
    <div className="fw-screen">
      <h3>Card for this copy only</h3>
      <p className="care-note">Stayblz doesn't keep this card. It is written only onto this PDF in your browser.</p>
      <label className="dc-field"><span>Name on card</span><input value={card.name} autoComplete="cc-name" onChange={(event) => onCard({ ...card, name: event.target.value })} /></label>
      <label className="dc-field"><span>Card number</span><input value={card.number} inputMode="numeric" autoComplete="cc-number" onChange={(event) => onCard({ ...card, number: event.target.value })} /></label>
      <div className="fw-split">
        <label className="dc-field"><span>Expiry</span><input value={card.expiry} inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY" onChange={(event) => onCard({ ...card, expiry: event.target.value })} /></label>
        <label className="dc-field"><span>CVC</span><input value={card.cvc} inputMode="numeric" autoComplete="cc-csc" onChange={(event) => onCard({ ...card, cvc: event.target.value })} /></label>
      </div>
      <div className="fw-actions">
        <button type="button" className="cm-btn cm-btn-primary fw-primary" disabled={!ready} onClick={onUse}>Use this card on the PDF</button>
        <button type="button" className="cm-btn" onClick={onHand}>I'll write it by hand</button>
      </div>
    </div>
  );
}

function Sign({ onDownload, onSigned, note }: { onDownload: () => void; onSigned: () => void; note: string }) {
  return (
    <div className="fw-screen">
      <h3>Print or download, then sign</h3>
      <p>Sign the paper copy. A signature drawn here is not offered. AQHA sends its own DocuSign only when a signature was left off a form they already have.</p>
      {note && <p role="status">{note}</p>}
      <div className="fw-actions">
        <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={onDownload}>Download PDF</button>
        <button type="button" className="cm-btn" onClick={() => window.print()}>Print</button>
        <label className="cm-btn">
          Snap or upload the signed form
          <input className="dc-file" type="file" accept="image/*,application/pdf" capture="environment" aria-label="Signed form" onChange={(event) => { if (event.target.files?.[0]) onSigned(); }} />
        </label>
      </div>
    </div>
  );
}

function IrAccount({ onYes }: { onYes: () => void }) {
  return (
    <div className="fw-screen">
      <h3>Have an IR account?</h3>
      <p>Interactive Registration is free at The Jockey Club. Stayblz does not submit this form.</p>
      <div className="fw-actions">
        <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={onYes}>Yes, I have an account</button>
        <a className="cm-btn" href={JOCKEY_CLUB_IR} target="_blank" rel="noreferrer">Create a free account</a>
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
  onSubmitted,
}: {
  rows: { label: string; value: string }[];
  photos: ReturnType<typeof useRegistrationPhotos>;
  copied: string;
  onCopy: (label: string) => void;
  onSave: () => void;
  onSubmitted: () => void;
}) {
  const [mode, setMode] = useState(jcSurface);
  const markings = rows.find((row) => row.label === "Markings")?.value ?? "";
  useEffect(() => {
    const media = window.matchMedia("(max-width: 800px)");
    const sync = () => setMode(jcSurface());
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return (
    <div className={`jc-split is-${mode}`} data-jc="fallback">
      <div className="jc-pane jc-fallback">
        <p>{mode === "phone" ? "Interactive Registration opens in the browser. Your values stay here." : "Interactive Registration opens in its own window, beside Stayblz."}</p>
        <p className="care-note">Sign-in cannot stay inside Stayblz. The Jockey Club login page refuses to be framed.</p>
        <button type="button" className="cm-btn" onClick={() => openJockeyClubWindow()}>{mode === "phone" ? "Open in browser" : "Open in its own window"}</button>
      </div>
      <aside className="jc-tools">
        <h3>Copy into Interactive Registration</h3>
        <p className="care-note">You sign in yourself. Stayblz does not submit this form.</p>
        <ul className="fw-summary">
          {rows.map((row) => (
            <li key={row.label}>
              <span>{row.label}</span>
              <strong>{row.value || "You fill this in"}</strong>
              <button type="button" className="cm-btn" disabled={!row.value} onClick={() => { void navigator.clipboard.writeText(row.value).then(() => onCopy(row.label)); }}>{copied === row.label ? "Copied" : "Copy"}</button>
            </li>
          ))}
        </ul>
        <h3>Photos and markings</h3>
        <div className="jc-thumbs">
          {REG_ANGLES.map((angle) => (
            <figure key={angle}>{photos.slots[angle].preview ? <img src={photos.slots[angle].preview!} alt="" /> : <span>{ANGLE_LABEL[angle]}</span>}<figcaption>{ANGLE_LABEL[angle]}</figcaption></figure>
          ))}
        </div>
        <p>{markings || "No confirmed markings yet."}</p>
        <button type="button" className="cm-btn" onClick={onSave}>Save photos to my phone</button>
        <button type="button" className="cm-btn" disabled={!markings} onClick={() => { if (markings) void navigator.clipboard.writeText(markings).then(() => onCopy("markings")); }}>{copied === "markings" ? "Copied" : "Copy markings"}</button>
        <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={onSubmitted}>I submitted it</button>
      </aside>
    </div>
  );
}

function Send({
  email,
  mail,
  horseName,
  title,
  checklist,
  note,
  onEmail,
  onSent,
}: {
  email: string | null;
  mail: string;
  horseName: string;
  title: string;
  checklist: string[];
  note: string;
  onEmail: () => void;
  onSent: (method: FilingMethod) => void;
}) {
  const subject = encodeURIComponent(`${horseName} ${title}`);
  const body = encodeURIComponent("Attach the PDF you just downloaded. Stayblz does not submit this form.");
  return (
    <div className="fw-screen">
      <h3>{email ? "Send it yourself" : "Mail it yourself"}</h3>
      <p>Stayblz never submits this form.</p>
      {email && (
        <div className="fw-actions">
          <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={onEmail}>Email {email}</button>
          <a className="cm-btn" href={`mailto:${email}?subject=${subject}&body=${body}`}>Open email</a>
        </div>
      )}
      {mail && (
        <div className="fw-mail">
          <p><strong>{mail}</strong></p>
          <ul>{checklist.map((item) => <li key={item}>{item}</li>)}</ul>
          <button type="button" className="cm-btn" onClick={() => void navigator.clipboard.writeText(mail)}>Copy</button>
        </div>
      )}
      <p>Attach the PDF you just downloaded.</p>
      {note && note !== "Attach the PDF you just downloaded." && <p role="status">{note}</p>}
      <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={() => onSent(email ? "email" : "mail")}>I sent it</button>
    </div>
  );
}

function Done({ jc, horseName, onClose }: { jc: boolean; horseName: string; onClose: () => void }) {
  return (
    <div className="fw-screen">
      <h3>You sent {horseName}'s form</h3>
      <p>{jc ? "The Jockey Club has it only if you submitted it in Interactive Registration." : "The registry has it only if you mailed or emailed it yourself."}</p>
      <p>Next: watch for their reply. Stayblz does not show the form as verified.</p>
      <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={onClose}>Done</button>
    </div>
  );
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
      {address ? <p>Forward their reply to <strong>{address}</strong> and it shows on this horse.</p> : soon ? <p>A private forward address is coming soon. The horse needs <code>GET /api/my-horses/:id/registry-inbox</code> from the breed-confirmation inbox (<code>reg-&lt;token&gt;@stayblz-app.com</code>).</p> : <p role="status">Looking up the forward address…</p>}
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
