import { useState, type FormEvent } from "react";
import "./tasks.css";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { accountDraftKey, useDraft } from "../ui/useDraft";
import {
  BUG_TEMPLATE,
  FILE_ACCEPT,
  KINDS,
  KIND_PLURAL,
  PRIORITIES,
  STATUSES,
  fileProblem,
  tasksApi,
  type Project,
  type Task,
  type TaskInput,
  type TaskPerson,
} from "./tasksApi";
import { ClipIcon, PeoplePicker, takeFiles } from "./taskBits";
import { StagedFiles } from "./TaskFiles";
import { say, uploadAll } from "./TaskDialog";

type Draft = Required<Pick<TaskInput, "title" | "details" | "status" | "priority" | "kind" | "area" | "projectId" | "listId" | "assigneeIds" | "startOn" | "dueOn">>;

/** New task: a short form with a bug template, files (pasted screenshots too) uploaded right after it's made. */
export function NewTaskDialog({
  people,
  projects,
  meId,
  defaults,
  onClose,
  onCreated,
}: {
  people: TaskPerson[];
  projects: Project[];
  meId: string;
  /** From the page: the group and list you're looking at. */
  defaults?: Partial<Draft>;
  onClose: () => void;
  /** `problem` = something to tell the person after the dialog closes (files that didn't upload). */
  onCreated: (task: Task, problem?: string) => void;
}) {
  const blank: Draft = {
    title: "",
    details: BUG_TEMPLATE,
    status: "todo",
    priority: "normal",
    kind: "bug",
    area: "",
    projectId: null,
    listId: null,
    assigneeIds: [],
    startOn: null,
    dueOn: null,
    ...defaults,
  };
  const onlyKind = (projectId: string | null) => projects.find((p) => p.id === projectId)?.onlyKind ?? null;
  if (blank.projectId && onlyKind(blank.projectId)) blank.kind = onlyKind(blank.projectId)!;
  const [value, setValue, clearDraft, restored] = useDraft<Draft>(accountDraftKey(meId, "team-task.new"), blank, {
    isEmpty: (v) => !v.title.trim() && (!v.details.trim() || v.details === BUG_TEMPLATE),
  });
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const set = (patch: Partial<Draft>) => setValue((v) => ({ ...v, ...patch }));
  const group = projects.find((p) => p.id === value.projectId);
  /** Type change: swap the bug template in or out while it's still untouched. */
  const kindPatch = (kind: Draft["kind"], details = value.details): Partial<Draft> => ({
    kind,
    details: kind === "bug" && !details.trim() ? BUG_TEMPLATE : kind !== "bug" && details === BUG_TEMPLATE ? "" : details,
  });
  const addFiles = (list: FileList | File[]) => {
    const ok: File[] = [];
    for (const f of Array.from(list)) {
      const why = fileProblem(f);
      if (why) setError(why);
      else ok.push(f);
    }
    if (ok.length) setFiles((old) => [...old, ...ok].slice(0, 10));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.title.trim()) return setError("Give the task a short title.");
    if (value.startOn && value.dueOn && value.startOn > value.dueOn) return setError("The start date is after the due date.");
    setBusy(true);
    setError("");
    try {
      // An untouched template isn't a description.
      const details = value.details === BUG_TEMPLATE ? "" : value.details;
      // A list from an old draft that isn't in the group any more is left out.
      const listId = group?.lists.some((l) => l.id === value.listId) ? value.listId : null;
      const { task } = await tasksApi.create({ ...value, listId, details });
      const { failed } = await uploadAll(task.id, files, undefined, setProgress);
      clearDraft();
      onCreated(
        { ...task, files: files.length - failed },
        failed
          ? `Task #${task.number} was made, but ${failed} file${failed > 1 ? "s" : ""} didn't upload. Open the task to add ${failed > 1 ? "them" : "it"} again.`
          : undefined,
      );
    } catch (reason) {
      setError(say(reason, "The task couldn't be saved. Try again."));
      setBusy(false);
    }
  }

  return (
    <Modal label="New task" onClose={onClose} className="modal-wide tk-dialog gx-layer">
      <DialogHead kicker="Team tasks" title="New task" onClose={onClose} />
      <form
        className="dlg tk-newform"
        onSubmit={submit}
        onPaste={(e) => {
          if (e.clipboardData.files.length) {
            e.preventDefault();
            addFiles(e.clipboardData.files);
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          addFiles(e.dataTransfer.files);
        }}
      >
        {restored && (
          <p className="tk-muted">
            We kept what you typed.{" "}
            <button type="button" className="tk-link" onClick={() => clearDraft()}>
              Start again
            </button>
          </p>
        )}
        <label className="tk-field tk-new-title">
          <span>Title</span>
          <input
            required
            maxLength={160}
            value={value.title}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="What's wrong or what's needed?"
            autoFocus
          />
        </label>
        <div className="tk-type-row" role="radiogroup" aria-label="Type">
          {KINDS.map((k) => (
            <button
              key={k.key}
              type="button"
              role="radio"
              aria-checked={value.kind === k.key}
              disabled={!!group?.onlyKind && group.onlyKind !== k.key}
              className={`tk-type${value.kind === k.key ? " is-on" : ""}`}
              onClick={() => set(kindPatch(k.key))}
            >
              {k.label}
            </button>
          ))}
          {group?.onlyKind && <span className="tk-muted tk-note">{group.name} only takes {KIND_PLURAL[group.onlyKind]}.</span>}
        </div>
        <label className="tk-field">
          <span>
            Description <small>Optional</small>
          </span>
          <textarea rows={7} maxLength={8000} value={value.details} onChange={(e) => set({ details: e.target.value })} />
        </label>
        <div className="tk-grid">
          <PeoplePicker label="For" people={people} value={value.assigneeIds} onChange={(ids) => set({ assigneeIds: ids })} />
          <label className="tk-field">
            <span>Group</span>
            <select
              value={value.projectId ?? ""}
              onChange={(e) => {
                const projectId = e.target.value || null;
                const only = onlyKind(projectId);
                set({ projectId, listId: null, ...(only && only !== value.kind ? kindPatch(only) : {}) });
              }}
            >
              <option value="">No group</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {!!group?.lists.length && (
            <label className="tk-field">
              <span>
                List <small>Optional</small>
              </span>
              <select value={value.listId ?? ""} onChange={(e) => set({ listId: e.target.value || null })}>
                <option value="">No list</option>
                {group.lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="tk-field">
            <span>Priority</span>
            <select value={value.priority} onChange={(e) => set({ priority: e.target.value as Draft["priority"] })}>
              {PRIORITIES.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="tk-field">
            <span>Step</span>
            <select value={value.status} onChange={(e) => set({ status: e.target.value as Draft["status"] })}>
              {STATUSES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="tk-field">
            <span>
              Start <small>Optional</small>
            </span>
            <input type="date" value={value.startOn ?? ""} onChange={(e) => set({ startOn: e.target.value || null })} />
          </label>
          <label className="tk-field">
            <span>
              Due <small>Optional</small>
            </span>
            <input type="date" value={value.dueOn ?? ""} onChange={(e) => set({ dueOn: e.target.value || null })} />
          </label>
          <label className="tk-field">
            <span>
              Area <small>Optional</small>
            </span>
            <input maxLength={60} value={value.area} onChange={(e) => set({ area: e.target.value })} placeholder="Chat, Paddock, Billing…" />
          </label>
        </div>
        <div className="tk-drop">
          <label className="tk-link tk-file-pick">
            <ClipIcon /> Add files
            <input type="file" className="tk-file-input" accept={FILE_ACCEPT} multiple onChange={(e) => addFiles(takeFiles(e.target))} />
          </label>
          <span className="tk-muted">Screenshots, screen recordings or PDFs. You can also paste (Ctrl+V) or drop them here.</span>
          <StagedFiles files={files} onChange={setFiles} />
        </div>
        {progress && (
          <p className="tk-muted" role="status">
            {progress}
          </p>
        )}
        {error && (
          <p className="tk-error" role="alert">
            {error}
          </p>
        )}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Create task"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
