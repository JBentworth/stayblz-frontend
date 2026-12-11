import { useEffect, useRef, useState } from "react";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { TopLayer } from "./HorseShare";
import { Icon } from "./ui";
import { errorText } from "./api";
import {
  KINDS,
  KIND_ORDER,
  PAPER_ACCEPT,
  addDays,
  addMonths,
  fileSize,
  papers,
  prepareFile,
  type HorsePaper,
  type PaperDetails,
  type PaperKind,
} from "./papers";

const detailsOf = (p: HorsePaper): PaperDetails => ({
  kind: p.kind,
  label: p.label,
  number: p.number,
  issuedOn: p.issuedOn ?? "",
  expiresOn: p.expiresOn ?? "",
  notes: p.notes,
});

/** A sheet of paper with lines: the "papers" mark used on the list and in this dialog. */
export const PaperIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </svg>
);

/**
 * Add or change one paper: what it is, its number and dates, a note, and a photo or PDF.
 * Saving sends the details first, then the file. If the file fails after the details were saved, the dialog
 * stays open on the saved paper (so trying again never makes a second copy) and says what happened.
 */
export default function PaperDialog({
  horseId,
  horseName,
  paper: startPaper,
  startKind = "microchip",
  onSaved,
  onClose,
}: {
  horseId: string;
  horseName: string;
  /** The paper being changed; none = a new one. */
  paper?: HorsePaper;
  startKind?: PaperKind;
  /** Every time the server saved something (details or file). */
  onSaved: (paper: HorsePaper) => void;
  onClose: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const [paper, setPaper] = useState<HorsePaper | undefined>(startPaper);
  const initial = useRef<PaperDetails>(
    startPaper ? detailsOf(startPaper) : { kind: startKind, label: "", number: "", issuedOn: "", expiresOn: "", notes: "" },
  );
  const [form, setForm] = useState<PaperDetails>(initial.current);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<"" | "saving" | "uploading">("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const keepEditing = useRef<HTMLButtonElement>(null);
  // The question sits at the end of the form: bring it into view (phones) and onto the keyboard.
  useEffect(() => {
    if (asking) keepEditing.current?.focus();
  }, [asking]);

  const words = KINDS[form.kind];
  const set = <K extends keyof PaperDetails>(key: K, value: PaperDetails[K]) => {
    setAsking(false); // typing again answers "Discard your changes?" with "no"
    setForm((f) => ({ ...f, [key]: value }));
  };
  const changed = !!file || (Object.keys(form) as (keyof PaperDetails)[]).some((k) => form[k] !== initial.current[k]);
  const datesWrong = !!(form.issuedOn && form.expiresOn && form.expiresOn < form.issuedOn);

  // Asked inside this dialog: a separate confirm pop-up would open underneath it (this one sits on top of the page).
  function close() {
    if (busy) return;
    if (changed) return setAsking(true);
    onClose();
  }

  function pick(list: FileList | null) {
    const chosen = list?.[0] ?? null;
    if (fileInput.current) fileInput.current.value = "";
    if (!chosen) return;
    setError("");
    setAsking(false);
    setFile(chosen);
  }

  async function save() {
    if (busy) return;
    setError("");
    if (!paper && !form.number.trim() && !form.label.trim() && !file) {
      setError(`Add the ${words.number.toLowerCase()} or a photo / PDF of it.`);
      return;
    }
    if (datesWrong) {
      setError("The expiry date is before the first date.");
      return;
    }
    let prepared: Awaited<ReturnType<typeof prepareFile>> | null = null;
    try {
      // Check the file before saving anything, so a wrong file never leaves a half-made paper behind.
      if (file) prepared = await prepareFile(file);
    } catch (e) {
      setError(errorText(e, "That file couldn't be used."));
      return;
    }
    setBusy("saving");
    let saved = paper;
    let savedNow = false;
    try {
      const unchanged = paper && (Object.keys(form) as (keyof PaperDetails)[]).every((k) => form[k] === initial.current[k]);
      if (!unchanged) {
        saved = (paper ? await papers.update(horseId, paper.id, form) : await papers.add(horseId, form)).paper;
        initial.current = form;
        savedNow = true;
        setPaper(saved);
        onSaved(saved);
      }
    } catch (e) {
      setBusy("");
      setError(errorText(e, "This paper couldn't be saved. Try again."));
      return;
    }
    if (prepared && saved) {
      setBusy("uploading");
      setProgress(0);
      try {
        const up = await papers.upload(horseId, saved.id, prepared, setProgress);
        setFile(null);
        onSaved(up.paper);
      } catch (e) {
        setBusy("");
        const why = errorText(e, "The file couldn't be uploaded.");
        setError(savedNow ? `The details are saved, but the file didn't upload. ${why} Try again.` : `${why} Try again.`);
        return;
      }
    }
    setBusy("");
    onClose();
  }

  const kindName = paper ? KINDS[paper.kind].name : "paper";

  return (
    <TopLayer>
      <Modal label={paper ? `Change ${kindName}` : `Add a paper for ${horseName}`} className="gx-layer cm-paper-dlg" onClose={close}>
        <DialogHead kicker={horseName} title={paper ? KINDS[form.kind].name : "Add a paper"} onClose={close} />
        <form
          className="cm-paper-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="cm-field">
            <span>What is it</span>
            <select value={form.kind} onChange={(e) => set("kind", e.target.value as PaperKind)} disabled={!!busy}>
              {KIND_ORDER.map((k) => (
                <option key={k} value={k}>{KINDS[k].name}</option>
              ))}
            </select>
            <small className="cm-hint">{words.hint}</small>
          </label>

          <div className="cm-paper-pair">
            <label className="cm-field">
              <span>{words.number} <small>Optional</small></span>
              <input
                value={form.number}
                maxLength={40}
                placeholder={words.numberHint}
                autoComplete="off"
                inputMode={form.kind === "microchip" ? "numeric" : undefined}
                onChange={(e) => set("number", e.target.value)}
                disabled={!!busy}
                data-autofocus
              />
            </label>
            <label className="cm-field">
              <span>Name <small>Optional</small></span>
              <input
                value={form.label}
                maxLength={80}
                placeholder={form.kind === "other" ? "e.g. Vaccination record" : KINDS[form.kind].name}
                onChange={(e) => set("label", e.target.value)}
                disabled={!!busy}
              />
            </label>
          </div>

          <div className="cm-paper-pair">
            <label className="cm-field">
              <span>{words.issued} <small>Optional</small></span>
              <input type="date" value={form.issuedOn} min="1980-01-01" max="2100-12-31" onChange={(e) => set("issuedOn", e.target.value)} disabled={!!busy} />
            </label>
            {(words.expires || form.expiresOn) && (
              <label className="cm-field">
                <span>{words.expires ?? "Valid until"} <small>Optional</small></span>
                <input
                  type="date"
                  value={form.expiresOn}
                  max="2100-12-31"
                  onChange={(e) => set("expiresOn", e.target.value)}
                  disabled={!!busy}
                  aria-invalid={datesWrong || undefined}
                />
              </label>
            )}
          </div>
          {datesWrong && <small className="cm-paper-bad" role="alert">The expiry date is before the first date.</small>}
          {form.issuedOn && !form.expiresOn && (form.kind === "coggins" || form.kind === "health") && (
            <div className="cm-paper-quick" role="group" aria-label="Set the expiry date">
              <span>Valid until:</span>
              {form.kind === "coggins" ? (
                <>
                  <button type="button" className="cm-btn cm-btn-sm cm-btn-ghost" onClick={() => set("expiresOn", addMonths(form.issuedOn, 6))}>6 months later</button>
                  <button type="button" className="cm-btn cm-btn-sm cm-btn-ghost" onClick={() => set("expiresOn", addMonths(form.issuedOn, 12))}>12 months later</button>
                </>
              ) : (
                <button type="button" className="cm-btn cm-btn-sm cm-btn-ghost" onClick={() => set("expiresOn", addDays(form.issuedOn, 30))}>30 days later</button>
              )}
            </div>
          )}

          <label className="cm-field">
            <span>Note <small>Optional</small></span>
            <textarea value={form.notes} maxLength={500} rows={2} placeholder="e.g. Vet, lab or where the original is kept" onChange={(e) => set("notes", e.target.value)} disabled={!!busy} />
          </label>

          <div className="cm-field">
            <span>Photo or PDF <small>Optional</small></span>
            <div className="cm-paper-file">
              <span className="cm-paper-file-icon" aria-hidden="true">{file ? <PaperIcon /> : paper?.file ? <PaperIcon /> : <Icon.Photo />}</span>
              <span className="cm-paper-file-text">
                {file ? (
                  <><strong>{file.name || "Chosen file"}</strong><small>{fileSize(file.size)} · ready to upload</small></>
                ) : paper?.file ? (
                  <><strong>{paper.file.name}</strong><small>{fileSize(paper.file.size)} · saved</small></>
                ) : (
                  <><strong>No file yet</strong><small>JPG, PNG, iPhone photo or PDF, up to 10 MB</small></>
                )}
              </span>
              <span className="cm-paper-file-actions">
                {file && (
                  <button type="button" className="cm-btn cm-btn-sm cm-btn-ghost" onClick={() => setFile(null)} disabled={!!busy}>Don't add</button>
                )}
                <button type="button" className="cm-btn cm-btn-sm" onClick={() => fileInput.current?.click()} disabled={!!busy}>
                  {file || paper?.file ? "Choose another" : "Choose file"}
                </button>
              </span>
              <input ref={fileInput} type="file" accept={PAPER_ACCEPT} hidden onChange={(e) => pick(e.target.files)} aria-label="Photo or PDF of the paper" />
            </div>
          </div>

          <p className="cm-note cm-paper-private"><Icon.Lock /> Only {horseName}'s owners can see this. It never shows on the horse's public profile.</p>

          {error && <p className="cm-error" role="alert">{error}</p>}
          {asking && (
            <div className="cm-paper-discard" role="group" aria-label="Discard your changes?">
              <p><strong>Discard your changes?</strong> What you typed or picked here won't be saved.</p>
              <div className="cm-row-end">
                <button type="button" className="cm-btn cm-btn-sm" onClick={() => setAsking(false)} ref={keepEditing}>Keep editing</button>
                <button type="button" className="cm-btn cm-btn-sm cm-paper-discard-yes" onClick={onClose}>Discard</button>
              </div>
            </div>
          )}
          {busy === "uploading" && (
            <div className="cm-paper-progress" role="status" aria-live="polite">
              <span className="cm-meter"><span style={{ width: `${Math.round(progress * 100)}%` }} /></span>
              <small>Uploading… {Math.round(progress * 100)}%</small>
            </div>
          )}

          <div className="cm-row-end cm-paper-dlg-actions">
            <button type="button" className="cm-btn cm-btn-ghost" onClick={close} disabled={!!busy || asking}>Cancel</button>
            <button type="submit" className="cm-btn cm-btn-primary" disabled={!!busy || asking}>
              {busy === "saving" ? "Saving…" : busy === "uploading" ? "Uploading…" : paper ? "Save" : "Add paper"}
            </button>
          </div>
        </form>
      </Modal>
    </TopLayer>
  );
}
