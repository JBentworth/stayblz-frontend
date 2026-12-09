import { useEffect, useRef, useState, type FormEvent } from "react";
import "./tasks.css";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { useConfirm } from "../ui/Confirm";
import { fmtDateTime, fmtDay } from "../../appTime";
import { ApiError } from "../../api";
import {
  IMAGE_TYPES,
  KINDS,
  MAX_IMAGE,
  PRIORITIES,
  STATUSES,
  tasksApi,
  type Task,
  type TaskComment,
  type TaskFile,
  type TaskInput,
  type TaskPerson,
} from "./tasksApi";

const say = (error: unknown, fallback: string) => (error instanceof ApiError || error instanceof Error ? error.message : fallback) || fallback;

/** Shared fields for a new task and for editing one. */
function TaskFields({ value, people, onChange }: { value: TaskInput; people: TaskPerson[]; onChange: (next: TaskInput) => void }) {
  return (
    <>
      <label className="tk-field">
        <span>Title</span>
        <input required maxLength={160} value={value.title ?? ""} onChange={(e) => onChange({ ...value, title: e.target.value })} placeholder="What's wrong or what's needed?" />
      </label>
      <label className="tk-field">
        <span>Details <small>Optional</small></span>
        <textarea rows={5} maxLength={8000} value={value.details ?? ""} onChange={(e) => onChange({ ...value, details: e.target.value })} placeholder="Steps to see it, what you expected, which device and browser…" />
      </label>
      <div className="tk-grid">
        <label className="tk-field">
          <span>Priority</span>
          <select value={value.priority ?? "normal"} onChange={(e) => onChange({ ...value, priority: e.target.value as TaskInput["priority"] })}>
            {PRIORITIES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        </label>
        <label className="tk-field">
          <span>Type</span>
          <select value={value.kind ?? "bug"} onChange={(e) => onChange({ ...value, kind: e.target.value as TaskInput["kind"] })}>
            {KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
          </select>
        </label>
        <label className="tk-field">
          <span>For</span>
          <select value={value.assigneeId ?? ""} onChange={(e) => onChange({ ...value, assigneeId: e.target.value || null })}>
            <option value="">Nobody yet</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="tk-field">
          <span>Status</span>
          <select value={value.status ?? "todo"} onChange={(e) => onChange({ ...value, status: e.target.value as TaskInput["status"] })}>
            {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        <label className="tk-field">
          <span>Area <small>Optional</small></span>
          <input maxLength={60} value={value.area ?? ""} onChange={(e) => onChange({ ...value, area: e.target.value })} placeholder="Chat, Paddock, Billing…" />
        </label>
        <label className="tk-field">
          <span>Due <small>Optional</small></span>
          <input type="date" value={value.dueOn ?? ""} onChange={(e) => onChange({ ...value, dueOn: e.target.value || null })} />
        </label>
      </div>
    </>
  );
}

/** New task: fields + optional screenshots, uploaded right after the task is made. */
export function NewTaskDialog({ people, onClose, onCreated }: { people: TaskPerson[]; onClose: () => void; onCreated: (task: Task) => void }) {
  const [value, setValue] = useState<TaskInput>({ title: "", details: "", priority: "normal", kind: "bug", status: "todo", area: "", assigneeId: null, dueOn: null });
  const [pictures, setPictures] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.title?.trim()) return setError("Give the task a short title.");
    setBusy(true);
    setError("");
    try {
      const { task } = await tasksApi.create(value);
      let failed = 0;
      for (const file of pictures) await tasksApi.addPicture(task.id, file).catch(() => (failed += 1));
      onCreated({ ...task, files: pictures.length - failed });
      if (failed) window.alert(`The task was made, but ${failed} picture${failed > 1 ? "s" : ""} didn't upload. Open the task to add ${failed > 1 ? "them" : "it"} again.`);
    } catch (reason) {
      setError(say(reason, "The task couldn't be saved. Try again."));
      setBusy(false);
    }
  }
  return (
    <Modal label="New task" onClose={onClose} className="modal-wide tk-dialog gx-layer">
      <DialogHead kicker="Team tasks" title="New task" onClose={onClose} />
      <form className="dlg" onSubmit={submit}>
        <TaskFields value={value} people={people} onChange={setValue} />
        <PicturePicker files={pictures} onChange={setPictures} />
        {error && <p className="tk-error" role="alert">{error}</p>}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Create task"}</button>
        </div>
      </form>
    </Modal>
  );
}

function PicturePicker({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const [problem, setProblem] = useState("");
  const add = (list: FileList | File[]) => {
    const ok: File[] = [];
    for (const f of Array.from(list)) {
      if (!IMAGE_TYPES.includes(f.type)) setProblem(`“${f.name}” isn't a picture (PNG, JPG, WebP or GIF).`);
      else if (f.size > MAX_IMAGE) setProblem(`“${f.name}” is over 10 MB.`);
      else ok.push(f);
    }
    if (ok.length) onChange([...files, ...ok].slice(0, 10));
  };
  return (
    <div
      className="tk-pick"
      onPaste={(e) => e.clipboardData.files.length && add(e.clipboardData.files)}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        add(e.dataTransfer.files);
      }}
    >
      <label className="btn btn-quiet tk-pick-button">
        Add screenshots
        <input type="file" accept={IMAGE_TYPES.join(",")} multiple hidden onChange={(e) => e.target.files && add(e.target.files)} />
      </label>
      <span className="tk-muted">or drop / paste them here (up to 10 MB each)</span>
      {problem && <p className="tk-error" role="alert">{problem}</p>}
      {files.length > 0 && (
        <ul className="tk-pick-list" aria-label="Screenshots to add">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              {f.name}
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}>×</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One task: edit its fields, see and add screenshots, comment, delete. */
export function TaskDialog({
  taskId,
  people,
  meId,
  canDeleteAll,
  onClose,
  onChanged,
  onDeleted,
}: {
  taskId: string;
  people: TaskPerson[];
  meId: string;
  canDeleteAll: boolean;
  onClose: () => void;
  onChanged: (task: Task) => void;
  onDeleted: (id: string) => void;
}) {
  const confirm = useConfirm();
  const [task, setTask] = useState<Task | null>(null);
  const [draft, setDraft] = useState<TaskInput>({});
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [files, setFiles] = useState<TaskFile[]>([]);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [comment, setComment] = useState("");
  const [uploading, setUploading] = useState(0);
  const [viewer, setViewer] = useState<TaskFile | null>(null);
  const live = useRef(true);
  const name = (id: string | null) => people.find((p) => p.id === id)?.name ?? (id ? "Former admin" : "Nobody");

  const load = () => {
    setLoadError("");
    tasksApi
      .get(taskId)
      .then((data) => {
        if (!live.current) return;
        setTask(data.task);
        setDraft(pick(data.task));
        setComments(data.comments);
        setFiles(data.files);
      })
      .catch((reason) => live.current && setLoadError(say(reason, "This task couldn't be opened.")));
  };
  useEffect(() => {
    live.current = true;
    load();
    return () => {
      live.current = false;
    };
  }, [taskId]); // eslint-disable-line react-hooks/exhaustive-deps

  const changed = task ? (Object.keys(draft) as (keyof TaskInput)[]).filter((k) => (draft[k] ?? null) !== (pick(task)[k] ?? null)) : [];

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!task || !changed.length) return;
    setSaving(true);
    setError("");
    try {
      const patch = Object.fromEntries(changed.map((k) => [k, draft[k] ?? null])) as TaskInput;
      const { task: next } = await tasksApi.update(task.id, patch);
      const merged = { ...next, comments: comments.length, files: files.length };
      setTask(merged);
      setDraft(pick(merged));
      onChanged(merged);
    } catch (reason) {
      setError(say(reason, "The change couldn't be saved. Try again."));
    } finally {
      setSaving(false);
    }
  }

  async function sendComment(e: FormEvent) {
    e.preventDefault();
    const text = comment.trim();
    if (!task || !text) return;
    try {
      const { comment: saved } = await tasksApi.comment(task.id, text);
      setComments((old) => [...old, saved]);
      setComment("");
      onChanged({ ...task, comments: comments.length + 1, files: files.length, updatedAt: new Date().toISOString() });
    } catch (reason) {
      setError(say(reason, "The comment couldn't be sent. Try again."));
    }
  }

  async function addPictures(list: FileList | File[]) {
    if (!task) return;
    for (const file of Array.from(list)) {
      if (!IMAGE_TYPES.includes(file.type)) {
        setError(`“${file.name}” isn't a picture (PNG, JPG, WebP or GIF).`);
        continue;
      }
      if (file.size > MAX_IMAGE) {
        setError(`“${file.name}” is over 10 MB.`);
        continue;
      }
      setUploading((n) => n + 1);
      try {
        const { file: saved } = await tasksApi.addPicture(task.id, file);
        setFiles((old) => [...old, saved]);
      } catch (reason) {
        setError(say(reason, `“${file.name}” didn't upload. Try again.`));
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  async function remove() {
    if (!task) return;
    if (!(await confirm({ title: `Delete task #${task.number}?`, message: "Its comments and screenshots are deleted too. This can't be undone.", confirmLabel: "Delete task", tone: "danger" })))
      return;
    try {
      await tasksApi.remove(task.id);
      onDeleted(task.id);
    } catch (reason) {
      setError(say(reason, "The task couldn't be deleted. Try again."));
    }
  }

  return (
    <Modal label={task ? `Task #${task.number}` : "Task"} onClose={onClose} className="modal-wide tk-dialog gx-layer">
      <DialogHead kicker={task ? `Task #${task.number}` : "Team tasks"} title={task?.title ?? "Opening…"} onClose={onClose} />
      {loadError ? (
        <div className="dlg">
          <p className="tk-error" role="alert">{loadError}</p>
          <div className="dlg-actions">
            <button type="button" className="btn btn-quiet" onClick={onClose}>Close</button>
            <button type="button" className="btn btn-primary" onClick={load}>Try again</button>
          </div>
        </div>
      ) : !task ? (
        <div className="dlg"><p className="tk-muted" role="status">Opening the task…</p></div>
      ) : (
        <div className="dlg tk-detail">
          <p className="tk-muted tk-meta">
            Reported by {name(task.createdBy)} · {fmtDateTime(task.createdAt)}
            {task.doneAt ? ` · Done ${fmtDateTime(task.doneAt)}` : ""}
          </p>
          <form onSubmit={save} className="tk-edit">
            <TaskFields value={draft} people={people} onChange={setDraft} />
            <div className="tk-row-end">
              {changed.length > 0 && <span className="tk-muted">Unsaved changes</span>}
              <button type="submit" className="btn btn-primary" disabled={!changed.length || saving}>{saving ? "Saving…" : "Save changes"}</button>
            </div>
          </form>

          <section className="tk-section" aria-labelledby="tk-pics">
            <h3 id="tk-pics">Screenshots {files.length > 0 && <small>({files.length})</small>}</h3>
            <div
              className="tk-pics"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void addPictures(e.dataTransfer.files);
              }}
            >
              {files.map((f) => (
                <button type="button" key={f.id} className="tk-pic" onClick={() => setViewer(f)} aria-label={`Open ${f.name}`}>
                  <img src={tasksApi.pictureUrl(f.id)} alt="" loading="lazy" />
                </button>
              ))}
              <label className="tk-pic tk-pic-add">
                {uploading ? "Uploading…" : "+ Add"}
                <input type="file" accept={IMAGE_TYPES.join(",")} multiple hidden onChange={(e) => e.target.files && void addPictures(e.target.files)} />
              </label>
            </div>
          </section>

          <section className="tk-section" aria-labelledby="tk-comments">
            <h3 id="tk-comments">Comments {comments.length > 0 && <small>({comments.length})</small>}</h3>
            {comments.length === 0 ? (
              <p className="tk-muted">No comments yet.</p>
            ) : (
              <ol className="tk-comments">
                {comments.map((c) => (
                  <li key={c.id} className={c.authorId === meId ? "is-mine" : ""}>
                    <p className="tk-comment-head"><strong>{name(c.authorId)}</strong> <span className="tk-muted">{fmtDateTime(c.createdAt)}</span></p>
                    <p className="tk-comment-body">{c.body}</p>
                  </li>
                ))}
              </ol>
            )}
            <form className="tk-comment-form" onSubmit={sendComment}>
              <label className="sr-only" htmlFor="tk-comment">Write a comment</label>
              <textarea
                id="tk-comment"
                rows={2}
                maxLength={4000}
                value={comment}
                placeholder="Write a comment…"
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void sendComment(e as unknown as FormEvent);
                }}
              />
              <button type="submit" className="btn btn-primary" disabled={!comment.trim()}>Comment</button>
            </form>
          </section>

          {error && <p className="tk-error" role="alert">{error}</p>}
          <div className="dlg-actions">
            {(task.createdBy === meId || canDeleteAll) && (
              <button type="button" className="btn btn-danger" onClick={remove}>Delete task</button>
            )}
            <button type="button" className="btn btn-quiet" onClick={onClose}>Close</button>
          </div>
        </div>
      )}
      {viewer && (
        <Modal label={viewer.name} onClose={() => setViewer(null)} className="modal-wide tk-viewer gx-layer">
          <DialogHead kicker="Screenshot" title={viewer.name} onClose={() => setViewer(null)} />
          <div className="dlg">
            <img className="tk-viewer-img" src={tasksApi.pictureUrl(viewer.id)} alt={viewer.name} />
            <p className="tk-muted">{name(viewer.uploadedBy)} · {fmtDateTime(viewer.createdAt)}</p>
          </div>
        </Modal>
      )}
    </Modal>
  );
}

const pick = (t: Task): TaskInput => ({
  title: t.title,
  details: t.details,
  status: t.status,
  priority: t.priority,
  kind: t.kind,
  area: t.area,
  assigneeId: t.assigneeId,
  dueOn: t.dueOn,
});

export const dueText = (day: string | null) => (day ? fmtDay(day, { month: "short", day: "numeric" }) : "");
