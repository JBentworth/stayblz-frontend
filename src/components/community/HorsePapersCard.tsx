import { useEffect, useRef, useState } from "react";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { useConfirm } from "../ui/Confirm";
import { useBackToClose } from "../ui/useBackToClose";
import { fmtDay, zoneDateInput } from "../../appTime";
import StayblzBriefLoader from "../../ai/StayblzBriefLoader";
import { TopLayer } from "./HorseShare";
import { errorText } from "./api";
import { PaperIcon } from "./PaperDialog";
import { PAPER_ACCEPT, prepareFile } from "./papers";
import { care, RECORD_LABEL, type CareRecord, type RecordKind } from "../../care/api";
import "./horse-papers-card.css";

const TYPES: { id: string; label: string; kind: RecordKind }[] = [
  { id: "registration", label: "Registration papers", kind: "registration" },
  { id: "coggins", label: "Coggins", kind: "coggins" },
  { id: "bill", label: "Bill of sale", kind: "bill_of_sale" },
  { id: "other", label: "Other", kind: "other" },
];

function paperName(record: CareRecord) {
  return record.notes.trim() || RECORD_LABEL[record.kind] || "Registration papers";
}

function fileOf(record: CareRecord) {
  return record.files?.[0] ?? null;
}

function PaperViewer({ horseId, horseName, record, onClose }: { horseId: string; horseName: string; record: CareRecord; onClose: () => void }) {
  const close = useBackToClose(onClose, "stayblzPapersCardViewer");
  const file = fileOf(record);
  const name = paperName(record);
  const [src, setSrc] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!file) return;
    let live = true;
    let objectUrl = "";
    fetch(care.recordFileUrl(horseId, record.id, file.id), { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) throw new Error("That paper couldn't be opened.");
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (live) setSrc(objectUrl);
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : "That paper couldn't be opened."));
    return () => {
      live = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file, horseId, record.id]);
  return (
    <TopLayer>
      <Modal label={`${name} for ${horseName}`} onClose={close} className="cm-paper-viewer">
        <DialogHead title={name} onClose={close} />
        {error ? <p className="cm-error" role="alert">{error}</p> : null}
        {!src && !error ? <p role="status"><StayblzBriefLoader compact compactLabel="Opening" /></p> : null}
        {src && file?.type === "application/pdf" ? <iframe title={name} src={src} /> : null}
        {src && file?.type !== "application/pdf" ? <img src={src} alt={name} /> : null}
      </Modal>
    </TopLayer>
  );
}

/** Owner papers, stored as Care records so the same file shows on Care → Records. */
export default function HorsePapersCard({
  horseId,
  horseName,
  registryDocuments = null,
}: {
  horseId: string;
  horseName: string;
  registryDocuments?: number | null;
}) {
  const confirm = useConfirm();
  const input = useRef<HTMLInputElement>(null);
  const [records, setRecords] = useState<CareRecord[] | null>(null);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<RecordKind>("registration");
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [viewing, setViewing] = useState<CareRecord | null>(null);

  function load() {
    return care.records(horseId).then((r) => {
      const rows = (r.records ?? []).filter((record) => (record.files?.length ?? 0) > 0 || record.kind === "registration" || record.kind === "bill_of_sale" || record.kind === "other" || record.kind === "coggins");
      setRecords(rows);
    }).catch((e) => {
      setRecords([]);
      setError(errorText(e, "Papers couldn't be loaded."));
    });
  }
  useEffect(() => {
    void load();
  }, [horseId]);

  async function saveFiles(files: FileList | null) {
    const chosen = [...(files ?? [])];
    if (!chosen.length || busy) return;
    setBusy(true);
    setError("");
    try {
      for (const file of chosen) {
        const prepared = await prepareFile(file);
        const label = TYPES.find((item) => item.kind === kind)?.label ?? "Registration papers";
        const added = await care.addRecord(horseId, { kind, recordOn: zoneDateInput(), notes: label });
        await care.addRecordFile(horseId, added.record.id, prepared.blob, prepared.type);
      }
      await load();
    } catch (e) {
      setError(errorText(e, "That paper couldn't be saved."));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function rename(record: CareRecord) {
    const next = draft.trim();
    if (!next) return;
    setBusy(true);
    setError("");
    try {
      await care.renameRecord(horseId, record.id, next);
      setRenaming(null);
      await load();
    } catch (e) {
      setError(errorText(e, "The name couldn't be saved."));
    } finally {
      setBusy(false);
    }
  }

  async function remove(record: CareRecord) {
    const sure = await confirm({
      title: "Delete this paper?",
      message: `${paperName(record)} will be removed from this horse and from Care records.`,
      confirmLabel: "Delete",
      cancelLabel: "Keep",
    });
    if (!sure) return;
    setBusy(true);
    setError("");
    try {
      await care.removeRecord(horseId, record.id);
      await load();
    } catch (e) {
      setError(errorText(e, "That paper couldn't be deleted."));
    } finally {
      setBusy(false);
    }
  }

  async function download(record: CareRecord) {
    const file = fileOf(record);
    if (!file) return;
    const res = await fetch(care.recordFileUrl(horseId, record.id, file.id), { credentials: "include" });
    if (!res.ok) {
      setError("That paper couldn't be downloaded.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = paperName(record);
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="cm-card gx-glass cm-papers-card" id="horse-papers" aria-labelledby="horse-papers-title">
      <div className="cm-papers-card-head">
        <div>
          <p className="cm-kicker">Owner only</p>
          <h2 id="horse-papers-title">Papers</h2>
          <p className="cm-hint">Photos and PDFs stay private. The same files show on Care → Records.</p>
        </div>
        <button type="button" className="cm-btn cm-btn-primary" disabled={busy} onClick={() => input.current?.click()}>
          <PaperIcon /> {busy ? "Saving…" : "Upload papers"}
        </button>
      </div>
      <div className="cm-papers-card-types" role="group" aria-label="Paper type">
        {TYPES.map((item) => (
          <button key={item.id} type="button" className="cm-papers-card-chip" aria-pressed={kind === item.kind} onClick={() => setKind(item.kind)}>
            {item.label}
          </button>
        ))}
      </div>
      <input
        ref={input}
        className="sr-only"
        type="file"
        accept={PAPER_ACCEPT}
        multiple
        onChange={(event) => void saveFiles(event.target.files)}
      />
      {busy ? <p role="status"><StayblzBriefLoader compact compactLabel="Saving papers" /></p> : null}
      {error ? <p className="cm-error" role="alert">{error}</p> : null}
      {records === null ? <p role="status"><StayblzBriefLoader compact compactLabel="Loading papers" /></p> : null}
      {records && records.length === 0 ? (
        <p className="cm-hint">
          {registryDocuments
            ? `No uploaded papers yet. ${registryDocuments} registry ${registryDocuments === 1 ? "document is" : "documents are"} listed under Registration & papers.`
            : "No papers saved yet. Upload a photo or PDF."}
        </p>
      ) : null}
      {records && records.length > 0 ? (
        <ul className="cm-papers-card-list">
          {records.map((record) => {
            const file = fileOf(record);
            return (
              <li key={record.id}>
                <button type="button" className="cm-papers-card-thumb" onClick={() => setViewing(record)} aria-label={`View ${paperName(record)}`}>
                  {file && file.type.startsWith("image/") ? (
                    <img src={care.recordFileUrl(horseId, record.id, file.id)} alt="" />
                  ) : (
                    <PaperIcon />
                  )}
                </button>
                <div className="cm-papers-card-body">
                  {renaming === record.id ? (
                    <form onSubmit={(event) => { event.preventDefault(); void rename(record); }}>
                      <input value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="Paper name" />
                      <button type="submit" className="cm-btn cm-btn-sm" disabled={busy}>Save</button>
                    </form>
                  ) : (
                    <button type="button" className="cm-papers-card-name" onClick={() => { setRenaming(record.id); setDraft(paperName(record)); }}>
                      {paperName(record)}
                    </button>
                  )}
                  <small>{RECORD_LABEL[record.kind]} · {fmtDay(record.createdAt)}</small>
                  <div className="cm-papers-card-actions">
                    <button type="button" className="cm-btn cm-btn-sm" onClick={() => setViewing(record)}>View</button>
                    <button type="button" className="cm-btn cm-btn-sm" onClick={() => void download(record)}>Download</button>
                    <button type="button" className="cm-btn cm-btn-sm" disabled={busy} onClick={() => void remove(record)}>Delete</button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      {viewing ? <PaperViewer horseId={horseId} horseName={horseName} record={viewing} onClose={() => setViewing(null)} /> : null}
    </section>
  );
}
