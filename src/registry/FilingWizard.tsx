import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Modal from "../components/Modal";
import { ApiError, api } from "../api";
import { fmtDateTime } from "../appTime";
import type { HorseDetail } from "../components/community/api";
import { documentCenterApi, titleCase, type EmailAqhaResult, type FilingMethod, type RegistryForm } from "./documentCenterApi";
import { filingPayload, type PaymentMethod } from "./filingPayload";
import { cardDigits, expiryMmyy, formatCardNumber, formatExpiry, stampCard } from "./cardPdf";
import { aqhaIdFromAnswers, localFormDate, registrationFromAnswers, stampFormFields } from "./formStamp";
import { ownerReplyEmail } from "./ownerEmail";
import { PDF_PREP_TIMEOUT_MS } from "./pdfWorker";
import { useAuth } from "../auth";
import {
  JOCKEY_CLUB_IR,
  clearDraft,
  clearJcProgress,
  draftHasWork,
  jcSurface,
  mailOvernight,
  mailUsps,
  officialFormUrl,
  pdfIsFinal,
  openJockeyClubWindow,
  copyRows,
  filingEmail,
  isJockeyClub,
  loadDraft,
  saveDraft,
  wizardSteps,
  type WizardStep,
} from "./filingWizardUtils";
import { registryFilings } from "./api";
import SignHere from "./SignHere";
import { decodeChoices, encodeChoices, questionFor } from "./formQuestions";
import type { PrefillValue } from "./documentCenterApi";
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
  passedPhotos,
  patchRegistrationPhotos,
  readMarkingsRecord,
  resetRegistrationPhotos,
  useRegistrationPhotos,
  type FaceMark,
  type HorseMarkings,
  type LegMark,
  type LegName,
  type RegAngle,
} from "./registrationPhotoStore";

const ANGLE_LABEL = { front: "Front", rear: "Rear", left: "Left side", right: "Right side" } as const;

/**
 * One decision per screen. AQHA forms are filled, signed in Stayblz, then printed
 * for mail or emailed to AQHA. Thoroughbreds finish in Jockey Club Interactive Registration.
 */
export default function FilingWizard({
  horse,
  doc,
  registry,
  onClose,
  onSubmitted,
  onJcOpened,
  onDiscarded,
}: {
  horse: HorseDetail;
  doc: RegistryForm;
  registry: string;
  onClose: () => void;
  onSubmitted: (status: "submitted", method: FilingMethod) => void;
  onJcOpened?: () => void;
  onDiscarded?: () => void;
}) {
  const photos = useRegistrationPhotos(horse.id);
  const { user } = useAuth();
  const steps = wizardSteps(doc, registry, horse);
  const saved = loadDraft(horse.id, doc.key);
  const [index, setIndex] = useState(() => Math.min(saved?.index ?? 0, steps.length - 1));
  const [speed, setSpeed] = useState(saved?.speed ?? "");
  const [payment, setPayment] = useState<"" | "hand" | PaymentMethod>(saved?.payment ?? "");
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const next = { ...(saved?.answers ?? {}) };
    const registration = String(horse.registrationNumber ?? "").trim();
    if (registration && !Object.keys(next).some((label) => /registration number/i.test(label) && next[label]?.trim())) {
      next["Registration number"] = registration;
    }
    return next;
  });
  const [proposedNames, setProposedNames] = useState<string[]>(() => {
    const names = saved?.proposedNames ?? [];
    return [names[0] ?? "", names[1] ?? "", names[2] ?? ""];
  });
  const [owners, setOwners] = useState<{ name: string }[]>(() => {
    if (saved?.owners?.length) return saved.owners;
    const listed = (horse.owners ?? []).filter((owner) => owner.status !== "pending").map((owner) => ({ name: owner.name }));
    return listed.length ? listed : [{ name: horse.owner?.name ?? "" }];
  });
  const [ir] = useState(saved?.ir ?? false);
  const [card, setCard] = useState({ number: "", expiry: "", cvc: "", name: "", zip: "" });
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState("");
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [signedBytes, setSignedBytes] = useState<Uint8Array | null>(null);
  const [applySignature, setApplySignature] = useState(false);
  const [toast, setToast] = useState("");
  const [discardOpen, setDiscardOpen] = useState(false);
  const [roster, setRoster] = useState<{ who: string; signed: boolean }[]>([]);
  const [pdfPrepError, setPdfPrepError] = useState("");
  const [pdfPrepTick, setPdfPrepTick] = useState(0);
  const [copyValues, setCopyValues] = useState<PrefillValue[] | null>(null);
  const [officialUrl, setOfficialUrl] = useState(officialFormUrl(doc));
  const [pdfFinal, setPdfFinal] = useState(false);
  const pdfFinalRef = useRef(false);
  const [markingsNote, setMarkingsNote] = useState("");
  const [inkPrint, setInkPrint] = useState(false);
  const [sendMethod, setSendMethod] = useState<"" | "email" | "mail">("");
  const [emailResult, setEmailResult] = useState<EmailAqhaResult | null>(null);
  const [emailError, setEmailError] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const jc = isJockeyClub(registry);
  const step = steps[index] ?? steps[0];
  const email = filingEmail(doc, registry);

  useEffect(() => {
    // Opening the wizard must not create a draft. The first save is the step after the first screen.
    if (index < 1) return;
    saveDraft(horse.id, doc.key, { index, speed, payment, answers, proposedNames, owners, ir });
  }, [answers, doc.key, horse.id, index, ir, owners, payment, proposedNames, speed]);

  const skipped = useRef("");
  useEffect(() => {
    const ready = step.id === "photos" && passedPhotos(photos) === 4;
    const confirmed = step.id === "markings" && photos.confirmed;
    const key = `${index}:${step.id}:${ready}:${confirmed}`;
    if (skipped.current === key || (!ready && !confirmed)) return;
    skipped.current = key;
    setIndex((current) => current + 1);
  }, [index, photos, step.id]);

  const payloadKey = JSON.stringify({ answers, card: payment === "card" ? card : null, owners, payment, proposedNames, speed });
  const payloadReady = useRef(payloadKey);
  useEffect(() => {
    if (payloadReady.current === payloadKey) return;
    payloadReady.current = payloadKey;
    setPdfBytes(null);
    setSignedBytes(null);
    setApplySignature(false);
    pdfFinalRef.current = false;
    setPdfFinal(false);
    setPdfPrepError("");
  }, [payloadKey]);

  useEffect(() => {
    if (step.id !== "sign" || pdfBytes) return;
    let live = true;
    const abort = new AbortController();
    setPdfPrepError("");
    const timer = window.setTimeout(() => abort.abort(), PDF_PREP_TIMEOUT_MS);
    void ensurePdf(false, abort.signal).then((bytes) => {
      if (!live) return;
      if (!bytes) return;
    }).catch((error) => {
      if (!live) return;
      if (abort.signal.aborted) {
        setPdfPrepError("The form is taking too long to prepare. Try again, or print and sign in ink.");
        return;
      }
      setPdfPrepError(error instanceof ApiError ? error.message : "The form could not be prepared. Try again, or print and sign in ink.");
    }).finally(() => window.clearTimeout(timer));
    return () => {
      live = false;
      abort.abort();
      window.clearTimeout(timer);
    };
  }, [pdfBytes, pdfPrepTick, step.id]);

  const draftStarted = index > 0 || draftHasWork(saved);

  function discardDraft() {
    clearDraft(horse.id, doc.key);
    clearJcProgress(horse.id, doc.key);
    resetRegistrationPhotos(horse.id);
    setIndex(0);
    setSpeed("");
    setPayment("");
    setAnswers({});
    setProposedNames(["", "", ""]);
    setOwners([{ name: horse.owner?.name ?? "" }]);
    setCard({ number: "", expiry: "", cvc: "", name: "", zip: "" });
    setPdfBytes(null);
    setSignedBytes(null);
    setApplySignature(false);
    setPdfFinal(false);
    setPdfPrepError("");
    setInkPrint(false);
    setCopyValues(null);
    setDiscardOpen(false);
    onDiscarded?.();
    onClose();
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
    setMarkingsNote("");
    try {
      const savedMarkings = await api.put<unknown>(`/api/my-horses/${horse.id}/markings/confirm`, { description });
      const next = readMarkingsRecord(savedMarkings);
      patchRegistrationPhotos(horse.id, {
        confirmed: true,
        chart: next?.chart ?? { ...photos.chart, description },
        draft: next?.chart.description || description,
        svg: next?.svg || photos.svg,
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 503 && error.code === "schema_pending") {
        setMarkingsNote("Marking confirmation is not available yet.");
        return;
      }
      if (error instanceof ApiError && error.status === 404) {
        patchRegistrationPhotos(horse.id, { confirmed: true, draft: description, chart: { ...photos.chart, description } });
        return;
      }
      setMarkingsNote(error instanceof ApiError ? error.message : "Markings could not be confirmed. Try again.");
    }
  }

  function payload(sign: boolean) {
    return filingPayload({
      proposedNames,
      speed,
      answers,
      owners,
      paymentMethod: payment,
      card,
      applySignature: sign,
      confirmDate: true,
      formDate: localFormDate(),
      registrationNumber: registrationFromAnswers(answers, horse.registrationNumber ?? ""),
    });
  }

  async function ensurePdf(sign = applySignature, signal?: AbortSignal) {
    if (sign && signedBytes) return signedBytes;
    if (!sign && pdfBytes) return pdfBytes;
    const res = await documentCenterApi.prefill(horse.id, doc.key, payload(sign), signal);
    const type = res.headers.get("content-type") || "";
    const finalPdf = pdfIsFinal(res.headers);
    if (!type.includes("pdf")) {
      const body = (await res.json()) as { values?: PrefillValue[]; officialUrl?: string | null; officialFormUrl?: string | null; pdfUrl?: string | null };
      setCopyValues(Array.isArray(body.values) ? body.values : []);
      setOfficialUrl(officialFormUrl(doc, body.officialFormUrl || body.officialUrl || body.pdfUrl));
      setNote("This form is filled on the registry site. The values are ready to copy.");
      setPdfPrepError("");
      return null;
    }
    let bytes = new Uint8Array(await res.arrayBuffer());
    pdfFinalRef.current = finalPdf;
    setPdfFinal(finalPdf);
    if (!finalPdf) {
      try {
        bytes = await stampFormFields(bytes, {
          registrationNumber: registrationFromAnswers(answers, horse.registrationNumber ?? ""),
          aqhaId: aqhaIdFromAnswers(answers),
          date: localFormDate(),
        });
      } catch {
        // Keep the backend PDF if an identity box rejects a stamp. Step 9 still has to open.
      }
      if (payment === "card" && card.number) {
        try {
          bytes = await stampCard(bytes, card);
        } catch {
          // Keep the backend PDF if a card box rejects a stamp. Step 9 still has to open.
        }
      }
    }
    if (sign) {
      setSignedBytes(bytes);
      setApplySignature(true);
    } else {
      setPdfBytes(bytes);
      setPdfPrepError("");
    }
    return bytes;
  }

  function downloadPdf() {
    if (sendBlocked) return;
    void ensurePdf(applySignature || !!signedBytes).then((bytes) => {
      if (!bytes) return;
      downloadBlob(pdfFile(bytes, doc.title));
    });
  }

  function downloadForInk() {
    const abort = new AbortController();
    const timer = window.setTimeout(() => abort.abort(), PDF_PREP_TIMEOUT_MS);
    void ensurePdf(applySignature || !!signedBytes, abort.signal).then((bytes) => {
      if (!bytes) {
        setPdfPrepError("The form could not be prepared for printing. Try again.");
        return;
      }
      downloadBlob(pdfFile(bytes, doc.title));
      setInkPrint(true);
      setSendMethod("mail");
      advance();
    }).catch(() => {
      setNote("The form could not be prepared for printing. Try again.");
      setPdfPrepError("The form could not be prepared for printing. Try again.");
    }).finally(() => window.clearTimeout(timer));
  }

  function retryPdfPrep() {
    setPdfPrepError("");
    setPdfBytes(null);
    setPdfPrepTick((value) => value + 1);
  }

  async function sendEmail() {
    if (emailBusy || sendBlocked) return;
    setSendMethod("email");
    setEmailBusy(true);
    setEmailError("");
    try {
      const result = await documentCenterApi.emailAqha(horse.id, doc.key, payload(true));
      setEmailResult(result);
      setApplySignature(true);
      onSubmitted("submitted", "email");
      clearDraft(horse.id, doc.key);
      setToast("Sent to AQHA");
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "The email could not be sent. Try again or print and mail the form.";
      setEmailError(message);
    } finally {
      setEmailBusy(false);
    }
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
  const paymentIndex = steps.findIndex((item) => item.id === "payment");
  const signIndex = steps.findIndex((item) => item.id === "sign");
  const cardMissing = payment === "card" && cardDigits(card.number).length < 12;
  const signatureMissing = !inkPrint && !signedBytes && !applySignature;
  const sendBlocked = step.id === "submitted" && (cardMissing || signatureMissing);
  const mail = mailUsps(doc);
  const overnight = mailOvernight(doc);
  const checklist = [
    doc.originalCertificateRequired ? (doc.originalCertificateHint || "Mail the original Certificate of Registration to AQHA with this form.") : "",
    !doc.originalCertificateRequired && /transfer|corrected|name_change/i.test(doc.key) ? "Include the original Certificate of Registration." : "",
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
        {step.id === "markings" && <Markings photos={photos} horseId={horse.id} note={markingsNote} onAccept={() => void acceptMarkings()} />}
        {step.id === "details" && (
          <Details
            horse={horse}
            markings={photos.confirmed ? photos.draft : ""}
            registrationNumber={answers["Registration number"] || horse.registrationNumber || ""}
            onYes={advance}
          />
        )}
        {step.id === "owners" && (
          <OwnersStep owners={owners} onChange={setOwners} onNext={advance} />
        )}
        {step.id === "names" && (
          <NameChoices names={proposedNames} onChange={setProposedNames} onNext={advance} />
        )}
        {step.id === "field" && (
          <FieldQuestion
            doc={doc}
            label={step.field || step.label}
            certificate={!!step.certificate}
            optional={!!step.optional}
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
            onHand={() => { setPayment("hand"); setCard({ number: "", expiry: "", cvc: "", name: "", zip: "" }); holdThen(advance); }}
            onAccount={(method) => { setPayment(method); setCard({ number: "", expiry: "", cvc: "", name: "", zip: "" }); holdThen(advance); }}
            onUse={() => { setPayment("card"); holdThen(advance); }}
          />
        )}
        {step.id === "sign" && (
          <>
            {note && <p className={copyValues ? "care-note" : "cm-error"} role={copyValues ? "status" : "alert"}>{note}</p>}
            {/international/i.test(doc.key) ? (
              <p className="care-note">
                Official form:{" "}
                <a href={officialUrl} target="_blank" rel="noreferrer">Open official AQHA form</a>
              </p>
            ) : null}
            {copyValues ? (
              <ValuesSign
                values={copyValues}
                officialUrl={officialUrl}
                onContinue={() => { setInkPrint(true); advance(); }}
              />
            ) : (
              <SignHere
                formKey={doc.key}
                bytes={pdfBytes}
                prepError={pdfPrepError}
                onRetryPrep={retryPdfPrep}
                signaturesRequired={doc.signaturesRequired ?? 1}
                signatureSpots={doc.signatureSpots}
                pdfFinal={pdfFinal}
                onInk={downloadForInk}
                onUploaded={advance}
                onStamped={(bytes) => { setSignedBytes(bytes); setApplySignature(true); }}
                onRoster={setRoster}
                onContinue={advance}
                onApplySaved={async () => {
                  setApplySignature(true);
                  if (!pdfFinalRef.current) {
                    void ensurePdf(true);
                    return null;
                  }
                  return ensurePdf(true);
                }}
              />
            )}
          </>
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
            overnight={overnight}
            horse={horse}
            markings={photos.confirmed ? photos.draft : photos.chart.description}
            speed={speed}
            rush={doc.rush?.amountUsd}
            roster={roster}
            title={titleCase(doc.title)}
            checklist={checklist}
            certificateHint={doc.originalCertificateRequired ? (doc.originalCertificateHint || "AQHA Rule REG118: mail the original Certificate of Registration with this form.") : ""}
            maxAttachmentBytes={doc.submission?.maxAttachmentBytes ?? null}
            note={note}
            method={sendMethod}
            inkPrint={inkPrint}
            replyEmail={doc.replyToEmail || doc.ownerEmail || ownerReplyEmail({ answers, accountEmail: user?.email })}
            buyerEmail={buyerEmailFromAnswers(answers)}
            officialUrl={officialUrl}
            showOfficial={/international/i.test(doc.key)}
            busy={emailBusy}
            error={emailError}
            result={emailResult}
            cardMissing={cardMissing}
            signatureMissing={signatureMissing}
            onReturnToCard={() => { if (paymentIndex >= 0) setIndex(paymentIndex); }}
            onReturnToSign={() => { if (signIndex >= 0) setIndex(signIndex); }}
            onMethod={setSendMethod}
            onPrint={() => downloadPdf()}
            onEmail={() => void sendEmail()}
            onRetry={() => void sendEmail()}
            onSent={(method) => void submitted(method)}
          />
        )}
        {step.id === "done" && (
          <Done
            jc={jc}
            horseId={horse.id}
            horseName={horse.name}
            docKey={doc.key}
            toast={toast}
            emailResult={emailResult}
            onUndo={() => void undoSend()}
            onClose={onClose}
            onPapers={() => onSubmitted("submitted", emailResult ? "email" : "mail")}
          />
        )}
        </div>
      </div>
      {discardOpen && (
        <Modal label="Discard this draft?" role="alertdialog" className="modal-sm gx-layer gx-glass fw-discard-dlg" onClose={() => setDiscardOpen(false)}>
          <div className="dlg fw-discard-confirm">
            <h2 className="dlg-title">Discard this draft?</h2>
            <p>This removes the filing started on this device. Nothing has been sent to the registry.</p>
            <div className="fw-discard-actions">
              <button type="button" className="cm-btn" onClick={() => setDiscardOpen(false)}>Cancel</button>
              <button type="button" className="cm-btn cm-btn-danger" onClick={discardDraft}>Discard</button>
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
      {preview ? <img src={preview} alt="" /> : <PhotoAngleIcon angle={angle} />}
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

function Markings({ photos, horseId, note = "", onAccept }: { photos: ReturnType<typeof useRegistrationPhotos>; horseId: string; note?: string; onAccept: () => void }) {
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
      {note && (
        <div className="fw-send-fail" role="alert">
          <p>{note}</p>
          <button type="button" className="cm-btn cm-btn-primary" onClick={onAccept}>Try again</button>
        </div>
      )}
      <div className="fw-dock">
        <button type="button" className="cm-btn cm-btn-primary fw-primary" disabled={!ready} onClick={onAccept}>Looks right</button>
      </div>
    </div>
  );
}

function Details({
  horse,
  markings,
  registrationNumber = "",
  speed,
  jc,
  rush,
  onYes,
  onSpeed,
}: {
  horse: HorseDetail;
  markings: string;
  registrationNumber?: string;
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
    ["Registration number", registrationNumber],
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
          <div className="fw-choice" role="radiogroup" aria-label="How fast should it go?">
            <button type="button" className="fw-card" role="radio" aria-checked={speed === "regular"} aria-pressed={speed === "regular"} onClick={() => onSpeed("regular")}><strong>Regular</strong><small>Standard handling</small></button>
            <button type="button" className="fw-card" role="radio" aria-checked={speed === "rush"} aria-pressed={speed === "rush"} onClick={() => onSpeed("rush")}>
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

function OwnersStep({ owners, onChange, onNext }: { owners: { name: string }[]; onChange: (owners: { name: string }[]) => void; onNext: () => void }) {
  const ready = owners.some((owner) => owner.name.trim());
  return (
    <div className="fw-screen">
      <h3>Who owns this horse?</h3>
      <p className="care-note">Add every owner named on the form. One signature is enough.</p>
      {owners.map((owner, index) => (
        <label key={index} className="dc-field">
          <span>Owner {index + 1}</span>
          <input value={owner.name} autoComplete="name" onChange={(event) => onChange(owners.map((row, rowIndex) => rowIndex === index ? { name: event.target.value } : row))} />
        </label>
      ))}
      <button type="button" className="cm-btn" onClick={() => onChange([...owners, { name: "" }])}>Add another owner</button>
      <div className="fw-dock">
        <button type="button" className="cm-btn cm-btn-primary fw-primary" disabled={!ready} onClick={onNext}>Next</button>
      </div>
    </div>
  );
}

function NameChoices({ names, onChange, onNext }: { names: string[]; onChange: (names: string[]) => void; onNext: () => void }) {
  const ready = !!names[0]?.trim();
  return (
    <div className="fw-screen">
      <h3>New name choices</h3>
      <p className="care-note">AQHA takes up to three names, 20 characters each, in order of preference.</p>
      {[0, 1, 2].map((index) => (
        <label key={index} className="dc-field">
          <span>Name Choice {index + 1}</span>
          <input
            value={names[index] ?? ""}
            maxLength={20}
            onChange={(event) => {
              const next = [names[0] ?? "", names[1] ?? "", names[2] ?? ""];
              next[index] = event.target.value;
              onChange(next);
            }}
          />
        </label>
      ))}
      <div className="fw-dock">
        <button type="button" className="cm-btn cm-btn-primary fw-primary" disabled={!ready} onClick={onNext}>Next</button>
      </div>
    </div>
  );
}

function FieldQuestion({ doc, label, certificate, optional = false, value, onChange, onNext }: { doc: RegistryForm; label: string; certificate: boolean; optional?: boolean; value: string; onChange: (value: string) => void; onNext: () => void }) {
  const question = questionFor(doc, label);
  const chosen = decodeChoices(value);
  const choice = question.kind === "choice" || question.kind === "checkbox";
  return (
    <div className="fw-screen">
      <h3>{label}</h3>
      {certificate ? (
        <p>This stays on the breeder's certificate. Stayblz doesn't change it.</p>
      ) : question.kind === "date" ? (
        <label className="dc-field">
          <span>{label}</span>
          <input value={value} inputMode="numeric" placeholder="MM/DD/YYYY" autoComplete="off" onChange={(event) => onChange(event.target.value)} />
        </label>
      ) : choice ? (
        <div className="fw-choice" role={question.multiple ? "group" : "radiogroup"} aria-label={label}>
          {question.options.map((option) => {
            const on = chosen.includes(option);
            return (
              <button
                key={option}
                type="button"
                className="fw-card"
                role={question.multiple ? "checkbox" : "radio"}
                aria-checked={on}
                aria-pressed={on}
                onClick={() => {
                  if (!question.multiple) {
                    onChange(option);
                    return;
                  }
                  const next = on ? chosen.filter((item) => item !== option) : [...chosen, option];
                  onChange(encodeChoices(next));
                }}
              >
                <strong>{option}</strong>
              </button>
            );
          })}
        </div>
      ) : (
        <label className="dc-field">
          <span>{label}</span>
          <input
            value={value}
            type={/email/i.test(label) ? "email" : "text"}
            inputMode={question.kind === "member" ? "numeric" : /email/i.test(label) ? "email" : "text"}
            autoComplete={/email/i.test(label) ? "email" : /phone/i.test(label) ? "tel" : "off"}
            onChange={(event) => onChange(event.target.value)}
          />
        </label>
      )}
      <div className="fw-dock">
        <button type="button" className="cm-btn cm-btn-primary fw-primary" disabled={!certificate && !optional && !value.trim()} onClick={onNext}>Next</button>
      </div>
    </div>
  );
}

function ValuesSign({ values, officialUrl, onContinue }: { values: PrefillValue[]; officialUrl?: string | null; onContinue: () => void }) {
  return (
    <div className="fw-screen">
      <h3>Sign here</h3>
      <p className="care-note">This form is filled on the registry site. Copy the values, sign the official form, then continue.</p>
      <ul className="fw-summary">
        {values.filter((row) => row.value).map((row) => (
          <li key={row.label}><span>{row.label}</span><strong>{row.value}</strong></li>
        ))}
      </ul>
      <div className="fw-dock">
        {officialUrl && <a className="cm-btn" href={officialUrl} target="_blank" rel="noreferrer">Open official AQHA form</a>}
        <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={onContinue}>Continue</button>
      </div>
    </div>
  );
}

function Options({ speed, jc, rush, onChoose }: { speed: "" | "regular" | "rush"; jc: boolean; rush?: number; onChoose: (speed: "regular" | "rush") => void }) {
  return (
    <div className="fw-screen">
      <h3>How fast should it go?</h3>
      <p className="care-note">Tap one. It moves on by itself. Nothing is checked until you choose.</p>
      <div className="fw-choice fw-dock" role="radiogroup" aria-label="How fast should it go?">
        <button type="button" className="fw-card" role="radio" aria-checked={speed === "regular"} aria-pressed={speed === "regular"} onClick={() => onChoose("regular")}><strong>Regular</strong><small>Standard handling</small></button>
        <button type="button" className="fw-card" role="radio" aria-checked={speed === "rush"} aria-pressed={speed === "rush"} onClick={() => onChoose("rush")}>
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
  onAccount,
  onUse,
}: {
  card: { number: string; expiry: string; cvc: string; name: string; zip: string };
  chosen: "" | "hand" | PaymentMethod;
  onCard: (card: { number: string; expiry: string; cvc: string; name: string; zip: string }) => void;
  onHand: () => void;
  onAccount: (method: "general_account" | "aqha_account") => void;
  onUse: () => void;
}) {
  const ready = cardDigits(card.number).length >= 12 && expiryMmyy(card.expiry).length >= 4 && card.name.trim();
  return (
    <div className="fw-screen">
      <h3>How will you pay?</h3>
      <p className="care-note">A card number is written onto this PDF for this filing only. Stayblz never stores it.</p>
      <div className="fw-choice">
        <button type="button" className="fw-card" aria-pressed={chosen === "general_account"} onClick={() => onAccount("general_account")}>
          <strong>Bill my general account</strong>
          <small>AQHA charges the account already on file</small>
        </button>
        <button type="button" className="fw-card" aria-pressed={chosen === "aqha_account"} onClick={() => onAccount("aqha_account")}>
          <strong>Bill my AQHA account</strong>
          <small>Use the AQHA account tied to this membership</small>
        </button>
      </div>
      <label className="dc-field"><span>Name on card</span><input value={card.name} autoComplete="cc-name" onChange={(event) => onCard({ ...card, name: event.target.value })} /></label>
      <label className="dc-field"><span>Card number</span><input value={card.number} inputMode="numeric" autoComplete="cc-number" onChange={(event) => onCard({ ...card, number: formatCardNumber(event.target.value) })} onBlur={(event) => onCard({ ...card, number: formatCardNumber(event.target.value) })} /></label>
      <div className="fw-pay-row">
        <label className="dc-field"><span>Expiry</span><input value={card.expiry} inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY" onChange={(event) => onCard({ ...card, expiry: formatExpiry(event.target.value) })} onBlur={(event) => onCard({ ...card, expiry: formatExpiry(event.target.value) })} /></label>
        <label className="dc-field"><span>Billing ZIP</span><input value={card.zip} inputMode="numeric" autoComplete="postal-code" onChange={(event) => onCard({ ...card, zip: event.target.value.replace(/\D/g, "").slice(0, 10) })} /></label>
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
                  <PhotoAngleIcon angle={angle} />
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
  overnight,
  horse,
  markings,
  speed,
  rush,
  roster,
  title,
  checklist,
  certificateHint,
  maxAttachmentBytes,
  note,
  method,
  inkPrint,
  replyEmail,
  buyerEmail,
  officialUrl,
  showOfficial,
  busy,
  error,
  result,
  cardMissing,
  signatureMissing,
  onReturnToCard,
  onReturnToSign,
  onMethod,
  onPrint,
  onEmail,
  onRetry,
  onSent,
}: {
  email: string | null;
  mail: string;
  overnight: string;
  horse: HorseDetail;
  markings: string;
  speed: "" | "regular" | "rush";
  rush?: number;
  roster: { who: string; signed: boolean }[];
  title: string;
  checklist: string[];
  certificateHint: string;
  maxAttachmentBytes: number | null;
  note: string;
  method: "" | "email" | "mail";
  inkPrint: boolean;
  replyEmail: string;
  buyerEmail: string;
  officialUrl: string;
  showOfficial: boolean;
  busy: boolean;
  error: string;
  result: EmailAqhaResult | null;
  cardMissing: boolean;
  signatureMissing: boolean;
  onReturnToCard: () => void;
  onReturnToSign: () => void;
  onMethod: (method: "" | "email" | "mail") => void;
  onPrint: () => void;
  onEmail: () => void;
  onRetry: () => void;
  onSent: (method: FilingMethod) => void;
}) {
  const fee = speed === "rush" ? (rush ? `Rush · extra $${rush}` : "Rush") : "Regular";
  const unsigned = roster.filter((row) => !row.signed).map((row) => row.who);
  const still = inkPrint ? "Owner" : unsigned.length ? unsigned.join(", ") : roster.length ? "Signed" : "One owner signature";
  const sheetLabel = inkPrint ? "Form to print & sign" : "Signed form";
  if (result) {
    return (
      <div className="fw-screen fw-send-success" role="status">
        <div className="fw-send-check" aria-hidden="true">✓</div>
        <h3>Sent to AQHA</h3>
        <p>{fmtDateTime(result.sentAt)}</p>
        <ul className="fw-summary">
          <li><span>To</span><strong>{result.emailedTo}</strong></li>
          {result.cc && <li><span>CC</span><strong>{result.cc}</strong></li>}
          {result.replyTo && <li><span>Reply-To</span><strong>{result.replyTo}</strong></li>}
        </ul>
        {result.savedToHorse && <p>A copy was saved to {horse.name}'s record.</p>}
        {certificateHint && <p className="fw-heads-up">{certificateHint}</p>}
        <div className="fw-dock">
          <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={() => onSent("email")}>Continue</button>
        </div>
      </div>
    );
  }
  const blocked = cardMissing || signatureMissing;
  return (
    <div className={`fw-screen${busy ? " is-sending" : ""}${error ? " is-send-error" : ""}`}>
      <h3>{email ? "Print to mail or email AQHA" : "Print to mail"}</h3>
      {blocked && (
        <div className="fw-send-fail" role="alert">
          <p>
            {cardMissing && signatureMissing
              ? "This page was reloaded, so the card details and signature are no longer on this device. Stayblz does not keep a card number or an unsigned download after a refresh."
              : cardMissing
                ? "This page was reloaded, so the card details are no longer on this device. Stayblz never stores the card number. Return to payment and enter the card again before you download."
                : "This page was reloaded, so the signature is no longer on this device. Return to Sign and sign again before you download."}
          </p>
          {cardMissing && (
            <button type="button" className="cm-btn cm-btn-primary" onClick={onReturnToCard}>Return to payment</button>
          )}
          {signatureMissing && (
            <button type="button" className="cm-btn cm-btn-primary" onClick={onReturnToSign}>Return to sign</button>
          )}
        </div>
      )}
      <p>{email ? "Print the filled and signed PDF, or email it straight to AQHA. Reply-To and CC go to the owner email on the form so AQHA responses land in that inbox." : "Print the filled and signed PDF and mail it to AQHA. This form is not emailed."}</p>
      {replyEmail ? <p>Reply-To: <strong>{replyEmail}</strong></p> : null}
      {buyerEmail ? <p>Buyer email: <strong>{buyerEmail}</strong></p> : null}
      {showOfficial && officialUrl ? (
        <p>
          Official form:{" "}
          <a href={officialUrl} target="_blank" rel="noreferrer">Open official AQHA form</a>
        </p>
      ) : null}
      <ul className="fw-summary fw-packet">
        <li><span>Horse</span><strong>{horse.name}</strong></li>
        <li><span>Form</span><strong>{title}</strong></li>
        <li><span>Sire / dam</span><strong>{[horse.sire, horse.dam].filter(Boolean).join(" / ") || "Not listed"}</strong></li>
        <li><span>Color</span><strong>{horse.color || "Not listed"}</strong></li>
        <li><span>Markings</span><strong>{markings || "None noted"}</strong></li>
        <li><span>Speed and fee</span><strong>{fee}</strong></li>
        <li><span>Signature</span><strong>{still}</strong></li>
      </ul>
      {certificateHint && <p className="fw-heads-up" role="status">{certificateHint}</p>}
      {checklist.filter((item) => item !== certificateHint).length > 0 && (
        <ul className="fw-summary">{checklist.filter((item) => item !== certificateHint).map((item) => <li key={item}><span>{item}</span></li>)}</ul>
      )}
      <div className={`fw-send-sheet${busy ? " is-folding" : ""}`} aria-hidden="true">
        <span>{sheetLabel}</span>
      </div>
      <div className="fw-mail-block">
        <h4>Print to mail</h4>
        <p><strong>USPS</strong> {mail}</p>
        <p><strong>Overnight / UPS / FedEx</strong> {overnight}</p>
        <button type="button" className="cm-btn" disabled={busy || blocked} onClick={onPrint}>Print or download the signed PDF</button>
        <button type="button" className="fw-card" aria-pressed={method === "mail"} disabled={busy || blocked} onClick={() => { onMethod("mail"); onSent("mail"); }}>
          <strong>Mark as mailed</strong>
          <small>After you print and send it</small>
        </button>
      </div>
      {email && (
        <div className="fw-mail-block">
          <h4>Email straight to AQHA</h4>
          <p>Stayblz emails the signed PDF to <strong>{email}</strong>. AQHA replies go to the owner email on the form{replyEmail ? <>: <strong>{replyEmail}</strong></> : "."}</p>
          {maxAttachmentBytes === 10485760 && <p className="care-note">AQHA accepts email attachments totaling 10 MB or smaller.</p>}
          <button type="button" className="cm-btn cm-btn-primary fw-primary" disabled={busy || blocked} onClick={onEmail}>
            {busy ? "Sending…" : "Email to AQHA"}
          </button>
        </div>
      )}
      {note && !error && <p role="status">{note}</p>}
      {error && (
        <div className="fw-send-fail" role="alert">
          <p>{error}</p>
          <button type="button" className="cm-btn cm-btn-primary" onClick={onRetry}>Try again</button>
        </div>
      )}
    </div>
  );
}

function Done({
  jc,
  horseId,
  horseName,
  docKey,
  toast,
  emailResult,
  onUndo,
  onClose,
  onPapers,
}: {
  jc: boolean;
  horseId: string;
  horseName: string;
  docKey: string;
  toast: string;
  emailResult: EmailAqhaResult | null;
  onUndo: () => void;
  onClose: () => void;
  onPapers: () => void;
}) {
  return (
    <div className="fw-screen">
      <h3>{emailResult ? "Sent to AQHA" : `You sent ${horseName}'s form`}</h3>
      {emailResult ? (
        <>
          <p>{fmtDateTime(emailResult.sentAt)}</p>
          <p>Emailed to {emailResult.emailedTo}{emailResult.cc ? `. CC and Reply-To: ${emailResult.cc}` : ""}.</p>
          {emailResult.savedToHorse && <p>A copy was saved to {horseName}'s record.</p>}
        </>
      ) : (
        <>
          <p>{jc ? "The Jockey Club has it only if you submitted it in Interactive Registration." : "The registry has it only if you mailed or emailed it."}</p>
          <p>Next: watch for their reply. Stayblz does not show the form as verified.</p>
        </>
      )}
      {!jc && <ReturnedPapers horseId={horseId} docKey={docKey} onSaved={onPapers} />}
      {toast && (
        <div className="fw-toast gx-glass" role="status">
          <p>{toast}</p>
          {!emailResult && <button type="button" className="cm-btn" onClick={onUndo}>Undo</button>}
        </div>
      )}
      <div className="fw-dock">
        <button type="button" className="cm-btn cm-btn-primary fw-primary" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}

function ReturnedPapers({ horseId, docKey, onSaved }: { horseId: string; docKey: string; onSaved: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function upload(file: File) {
    setBusy(true);
    setNote("");
    try {
      await documentCenterApi.uploadPapers(horseId, docKey, file);
      setNote("Returned papers saved on this horse.");
      onSaved();
    } catch (error) {
      setNote(error instanceof ApiError ? error.message : "The papers could not be uploaded.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="fw-returned">
      <h4>Returned papers</h4>
      <p className="care-note">When AQHA sends the processed papers, they land on Registration & papers. If they arrive another way, upload a file or snap a photo.</p>
      <label className="cm-btn">
        {busy ? "Uploading…" : "Upload or snap returned papers"}
        <input
          className="dc-file"
          type="file"
          accept="image/*,application/pdf"
          capture="environment"
          aria-label="Upload or snap returned papers"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
            event.target.value = "";
          }}
        />
      </label>
      {note && <p role="status">{note}</p>}
    </div>
  );
}

function AddressText({ address }: { address: string }) {
  const at = address.lastIndexOf("@");
  const head = at > 0 ? address.slice(0, at) : address;
  const tail = at > 0 ? address.slice(at) : "";
  return (
    <span className="jc-address-text" title={address}>
      <span className="is-head">{head}</span>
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

function buyerEmailFromAnswers(answers: Record<string, string>) {
  for (const [label, value] of Object.entries(answers)) {
    if (/buyer email/i.test(label) && value.trim().includes("@")) return value.trim();
  }
  return "";
}

function holdThen(run: () => void) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.setTimeout(run, reduce ? 0 : 160);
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
      ) : soon ? <p>A private forward address is coming soon. Replies from the registry will show on this horse once that address is ready.</p> : <p role="status">Looking up the forward address…</p>}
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

