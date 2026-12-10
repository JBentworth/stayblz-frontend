import { useState } from "react";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { fmtDateTime } from "../../appTime";
import { FILE_RULES, tasksApi, type TaskFile, type TaskPerson } from "./tasksApi";
import { personName, sizeText } from "./taskBits";

const what = (f: TaskFile) => FILE_RULES[f.type]?.what ?? "pdf";

/** A row of files: pictures as thumbnails, screen recordings and PDFs as tiles. Opens a viewer. */
export function FileTiles({
  files,
  people,
  meId,
  canRemoveAll,
  onRemove,
}: {
  files: TaskFile[];
  people: TaskPerson[];
  meId: string;
  canRemoveAll: boolean;
  onRemove?: (file: TaskFile) => void;
}) {
  const [open, setOpen] = useState<TaskFile | null>(null);
  if (!files.length) return null;
  return (
    <>
      <ul className="tk-files" aria-label="Files">
        {files.map((f) => (
          <li key={f.id}>
            <button type="button" className={`tk-file is-${what(f)}`} onClick={() => setOpen(f)} aria-label={`Open ${f.name}`}>
              {what(f) === "picture" ? (
                <img src={tasksApi.fileUrl(f.id)} alt="" loading="lazy" />
              ) : (
                <span className="tk-file-tile" aria-hidden="true">
                  <span className="tk-file-icon">{what(f) === "video" ? "▶" : "PDF"}</span>
                  <span className="tk-file-name">{f.name}</span>
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <Modal label={open.name} onClose={() => setOpen(null)} className="modal-wide tk-viewer gx-layer">
          <DialogHead kicker={what(open) === "video" ? "Screen recording" : what(open) === "pdf" ? "PDF" : "Picture"} title={open.name} onClose={() => setOpen(null)} />
          <div className="dlg">
            {what(open) === "picture" ? (
              <img className="tk-viewer-media" src={tasksApi.fileUrl(open.id)} alt={open.name} />
            ) : what(open) === "video" ? (
              <video className="tk-viewer-media" src={tasksApi.fileUrl(open.id)} controls playsInline preload="metadata" />
            ) : (
              <p className="tk-muted">PDFs open in your device's own viewer.</p>
            )}
            <p className="tk-muted">
              {personName(people, open.uploadedBy)} · {fmtDateTime(open.createdAt)} · {sizeText(open.size)}
            </p>
            <div className="dlg-actions">
              {onRemove && (open.uploadedBy === meId || canRemoveAll) && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => {
                    onRemove(open);
                    setOpen(null);
                  }}
                >
                  Remove file
                </button>
              )}
              <a className="btn btn-quiet" href={tasksApi.fileUrl(open.id)} download={open.name}>
                Download
              </a>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

/** Files waiting to go up (new task, a comment): names with a remove button. */
export function StagedFiles({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  if (!files.length) return null;
  return (
    <ul className="tk-staged" aria-label="Files to add">
      {files.map((f, i) => (
        <li key={`${f.name}-${i}`}>
          <span className="tk-staged-name">{f.name}</span>
          <span className="tk-muted">{sizeText(f.size)}</span>
          <button type="button" aria-label={`Remove ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}>
            ×
          </button>
        </li>
      ))}
    </ul>
  );
}
