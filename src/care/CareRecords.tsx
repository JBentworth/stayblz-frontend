import { useEffect, useState, type FormEvent } from "react";
import { fmtDay } from "../appTime";
import { errorText } from "../components/community/api";
import { RECORD_LABEL, care, type CareRecord, type RecordKind } from "./api";
import { CareDate, CareFile } from "./CareFields";

const VET: RecordKind[] = ["exam", "procedure", "xray", "vaccine", "coggins", "health"];

/** Visit records for a vet, and a shoeing form for a farrier, plus the horse's timeline. */
export default function CareRecords({ horseId, horseName, readOnly = false, readOnlyNote }: { horseId: string; horseName: string; readOnly?: boolean; readOnlyNote?: string }) {
  const [records, setRecords] = useState<CareRecord[] | null>(null);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<RecordKind>("exam");
  const [recordOn, setRecordOn] = useState("");
  const [notes, setNotes] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [shoeType, setShoeType] = useState("");
  const [front, setFront] = useState("");
  const [hind, setHind] = useState("");
  const [nextDue, setNextDue] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const shoeing = kind === "shoeing";

  function load() {
    return care.records(horseId).then((r) => setRecords(r.records)).catch((e) => {
      setRecords([]);
      setError(errorText(e, "Records couldn't be loaded."));
    });
  }
  useEffect(() => {
    void load();
  }, [horseId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const body = shoeing
        ? { kind, recordOn, notes: notes.trim(), shoeType: shoeType.trim(), front: front.trim(), hind: hind.trim(), nextDue: nextDue || null, expiresOn: null }
        : { kind, recordOn, notes: notes.trim(), expiresOn: kind === "coggins" || kind === "health" ? expiresOn || null : null, shoeType: null, front: null, hind: null, nextDue: null };
      const result = await care.addRecord(horseId, body);
      if (file) await care.addRecordFile(horseId, result.record.id, file, file.type || "application/octet-stream");
      setNotes("");
      setFile(null);
      await load();
    } catch (e) {
      setError(errorText(e, "The record couldn't be saved."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="care-card gx-glass">
      <div>
        <p className="care-kicker">{horseName}</p>
        <h2>Records</h2>
      </div>
      {readOnly ? <p className="care-note">{readOnlyNote ?? "You can read the records named on your invite."}</p> : (
      <form className="care-invite" onSubmit={(e) => void submit(e)}>
        <div className="care-pick">
          <p className="care-kicker">Kind</p>
          <div className="care-kinds" role="group" aria-label="Kind">
            {[...VET, "shoeing" as const].map((value) => (
              <button key={value} type="button" data-kind={value} aria-pressed={kind === value} onClick={() => setKind(value)}>
                <span className="care-kind-full">{RECORD_LABEL[value]}</span>
                {value === "health" && <span className="care-kind-short">Health cert.</span>}
              </button>
            ))}
          </div>
        </div>
        <CareDate label="Date" value={recordOn} onChange={setRecordOn} required />
        {shoeing ? (
          <>
            <label className="cm-field"><span>Shoe type</span><input value={shoeType} onChange={(e) => setShoeType(e.target.value)} /></label>
            <div className="care-row two">
              <label className="cm-field"><span>Front</span><input value={front} onChange={(e) => setFront(e.target.value)} /></label>
              <label className="cm-field"><span>Hind</span><input value={hind} onChange={(e) => setHind(e.target.value)} /></label>
            </div>
            <CareDate label="Next due" value={nextDue} onChange={setNextDue} />
          </>
        ) : (
          (kind === "coggins" || kind === "health") && (
            <CareDate label="Expires" value={expiresOn} onChange={setExpiresOn} />
          )
        )}
        <label className="cm-field">
          <span>Notes</span>
          <textarea className="care-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <CareFile label="File" file={file} onFile={setFile} />
        {error && (
          <p className="cm-error" role="alert">
            {error} <button type="button" className="cm-btn" onClick={() => void load()}>Try again</button>
          </p>
        )}
        <button type="submit" className="cm-btn cm-btn-primary" disabled={busy || !recordOn}>{busy ? "Saving…" : "Add record"}</button>
      </form>
      )}
      <h3>Timeline</h3>
      {records === null ? <p role="status">Loading…</p> : records.length === 0 ? <p className="care-note">{readOnly ? "No care records have been shared with you." : "No care records yet. Add an exam, a vaccine, or a shoeing above."}</p> : (
        <ol className="care-timeline">
          {records.map((record) => (
            <li key={record.id}>
              <strong>{RECORD_LABEL[record.kind]} · {fmtDay(record.recordOn)}</strong>
              <small>Added {fmtDay(record.createdAt)}</small>
              {record.notes && <span>{record.notes}</span>}
              {record.kind === "shoeing" && <span>{[record.shoeType, record.front && `front ${record.front}`, record.hind && `hind ${record.hind}`].filter(Boolean).join(" · ")}</span>}
              {record.nextDue && <span>Next due {fmtDay(record.nextDue)}</span>}
              {record.expiresOn && <span>Expires {fmtDay(record.expiresOn)}</span>}
              {(record.files ?? []).map((file) => (
                <a key={file.id} href={care.recordFileUrl(horseId, record.id, file.id)} target="_blank" rel="noreferrer">
                  {file.type === "application/pdf" ? "Open PDF" : "Open file"}
                </a>
              ))}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
