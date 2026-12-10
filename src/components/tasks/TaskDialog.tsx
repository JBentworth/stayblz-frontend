import { useEffect, useLayoutEffect, useRef, useState } from "react";
import "./tasks.css";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { useConfirm } from "../ui/Confirm";
import { accountDraftKey } from "../ui/useDraft";
import { fmtDateTime } from "../../appTime";
import { ApiError } from "../../api";
import {
  FILE_ACCEPT,
  KINDS,
  KIND_PLURAL,
  PRIORITIES,
  STATUSES,
  fileProblem,
  tasksApi,
  type CheckItem,
  type Project,
  type Task,
  type TaskComment,
  type TaskEvent,
  type TaskFile,
  type TaskInput,
  type TaskPerson,
} from "./tasksApi";
import { MentionText, PeoplePicker, dueState, personName, takeFiles } from "./taskBits";
import { FileTiles } from "./TaskFiles";
import { Composer, Timeline } from "./Activity";

export const say = (error: unknown, fallback: string) =>
  (error instanceof ApiError || error instanceof Error ? error.message : fallback) || fallback;
const newId = () => Math.random().toString(36).slice(2, 12);

/** Uploads files one by one; returns the saved ones and how many failed. */
export async function uploadAll(taskId: string, files: File[], commentId?: string, onProgress?: (text: string) => void) {
  const saved: TaskFile[] = [];
  let failed = 0;
  for (const [i, file] of files.entries()) {
    try {
      const { file: row } = await tasksApi.addFile(taskId, file, commentId, (f) =>
        onProgress?.(`Uploading ${i + 1} of ${files.length}… ${Math.round(f * 100)}%`),
      );
      saved.push(row);
    } catch {
      failed += 1;
    }
  }
  onProgress?.("");
  return { saved, failed };
}

/** One task: every field saves as you change it; description, checklist, files, comments and history. */
export function TaskDialog({
  taskId,
  people,
  projects,
  meId,
  isSuper,
  onClose,
  onChanged,
  onDeleted,
  onDuplicated,
}: {
  taskId: string;
  people: TaskPerson[];
  projects: Project[];
  meId: string;
  isSuper: boolean;
  onClose: () => void;
  onChanged: (task: Task) => void;
  onDeleted: (id: string) => void;
  /** A copy was made: the page adds it and opens it. */
  onDuplicated: (task: Task) => void;
}) {
  const confirm = useConfirm();
  const [task, setTask] = useState<Task | null>(null);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [files, setFiles] = useState<TaskFile[]>([]);
  const [events, setEvents] = useState<TaskEvent[]>([]);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saved, setSaved] = useState("");
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState("");
  const [editingDetails, setEditingDetails] = useState(false);
  const [details, setDetails] = useState("");
  const [title, setTitle] = useState("");
  const [area, setArea] = useState("");
  const [newCheck, setNewCheck] = useState("");
  const [copying, setCopying] = useState(false);
  const live = useRef(true);
  const saveSeq = useRef(0);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  // The title box grows with the title (it wraps instead of being cut off on phones).
  useLayoutEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [title, task?.id]);

  const accept = (next: Task, extra?: Partial<Task>) => {
    const merged = { ...next, comments: comments.length, files: files.length, unseen: false, ...extra };
    setTask(merged);
    onChanged(merged);
  };
  const load = (quiet = false) => {
    if (!quiet) setLoadError("");
    const seq = saveSeq.current;
    tasksApi
      .get(taskId)
      .then((data) => {
        // A change made while this was loading wins over the older copy.
        if (!live.current || seq !== saveSeq.current) return;
        setTask(data.task);
        setTitle(data.task.title);
        setArea(data.task.area);
        setComments(data.comments);
        setFiles(data.files);
        setEvents(data.events);
        onChanged({ ...data.task, unseen: false });
      })
      .catch((reason) => live.current && !quiet && setLoadError(say(reason, "This task couldn't be opened.")));
  };
  useEffect(() => {
    live.current = true;
    load();
    return () => {
      live.current = false;
    };
  }, [taskId]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Saves a change straight away; shows it at once and puts it back if the server says no. */
  /** true = saved. */
  async function save(patch: TaskInput, word = "Saved"): Promise<boolean> {
    if (!task) return false;
    // Two quick changes can come back in the wrong order: only the newest one decides what's shown.
    const mine = ++saveSeq.current;
    const before = task;
    setError("");
    setTask({ ...task, ...patch } as Task);
    try {
      const { task: next } = await tasksApi.update(task.id, patch);
      if (!live.current) return true;
      if (mine === saveSeq.current) accept(next);
      setSaved(word);
      window.setTimeout(() => live.current && setSaved(""), 1800);
      // History lines come from the server.
      tasksApi.get(task.id).then((d) => live.current && setEvents(d.events)).catch(() => undefined);
      return true;
    } catch (reason) {
      if (!live.current) return false;
      if (mine === saveSeq.current) setTask(before);
      setError(say(reason, "That change couldn't be saved. Try again."));
      // Show what the server really has (another change may have gone through meanwhile).
      load(true);
      return false;
    }
  }

  const setChecklist = (list: CheckItem[]) => void save({ checklist: list }, "Checklist saved");

  async function addFiles(list: FileList | File[]) {
    if (!task) return;
    const ok: File[] = [];
    for (const f of Array.from(list)) {
      const why = fileProblem(f);
      if (why) setError(why);
      else ok.push(f);
    }
    if (!ok.length) return;
    const { saved: rows, failed } = await uploadAll(task.id, ok, undefined, setProgress);
    setFiles((old) => [...old, ...rows]);
    if (failed) setError(`${failed} file${failed > 1 ? "s" : ""} didn't upload. Try again.`);
    onChanged({ ...task, files: files.length + rows.length, updatedAt: new Date().toISOString(), unseen: false });
  }

  async function removeFile(file: TaskFile) {
    if (!(await confirm({ title: "Remove this file?", message: `${file.name} is deleted for everyone. This can't be undone.`, confirmLabel: "Remove file", tone: "danger" })))
      return;
    try {
      await tasksApi.removeFile(file.id);
      setFiles((old) => old.filter((f) => f.id !== file.id));
    } catch (reason) {
      setError(say(reason, "The file couldn't be removed. Try again."));
    }
  }

  async function remove() {
    if (!task) return;
    if (
      !(await confirm({
        title: `Delete task #${task.number}?`,
        message: "Its comments, files and history are deleted too. This can't be undone.",
        confirmLabel: "Delete task",
        tone: "danger",
      }))
    )
      return;
    try {
      await tasksApi.remove(task.id);
      onDeleted(task.id);
    } catch (reason) {
      setError(say(reason, "The task couldn't be deleted. Try again."));
    }
  }

  const copy = async (text: string, done: string, fallback: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setSaved(done);
    } catch {
      setSaved(fallback);
    }
    window.setTimeout(() => live.current && setSaved(""), 1800);
  };
  const copyLink = () => copy(`${window.location.origin}/tasks?task=${taskId}`, "Link copied", "Copy the address from the address bar");
  // For a chat message, a release note or another tool.
  const copyText = () =>
    task &&
    copy(
      `#${task.number} ${task.title}${task.details.trim() ? `\n\n${task.details.trim()}` : ""}\n${window.location.origin}/tasks?task=${task.id}`,
      "Title and description copied",
      "Copying isn't allowed in this browser",
    );
  async function duplicate() {
    if (!task || copying) return;
    setCopying(true);
    setError("");
    try {
      const { task: made } = await tasksApi.duplicate(task.id);
      onDuplicated(made);
    } catch (reason) {
      setError(say(reason, "The copy couldn't be made. Try again."));
      setCopying(false);
    }
  }

  const project = task ? projects.find((p) => p.id === task.projectId) : undefined;
  const list = project?.lists.find((l) => l.id === task?.listId);
  const taskFiles = files.filter((f) => !f.commentId);
  const canDelete = !!task && (task.createdBy === meId || isSuper);

  return (
    <Modal label={task ? `Task #${task.number}` : "Task"} onClose={onClose} className="modal-wide tk-dialog tk-task gx-layer">
      <DialogHead
        kicker={
          task ? (
            <>
              #{task.number}
              {project && (
                <>
                  {" · "}
                  {project.name}
                  {list && ` › ${list.name}`}
                </>
              )}
            </>
          ) : (
            "Team tasks"
          )
        }
        title={
          task ? (
            <textarea
              ref={titleRef}
              className="tk-title-input"
              aria-label="Title"
              rows={1}
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
              onBlur={() => {
                const next = title.trim();
                if (!next) setTitle(task.title);
                else if (next !== task.title) void save({ title: next }, "Title saved");
              }}
              onKeyDown={(e) => {
                // Enter saves (but not while an input method is still composing a word).
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  (e.target as HTMLTextAreaElement).blur();
                }
              }}
            />
          ) : (
            "Opening…"
          )
        }
        onClose={onClose}
      />
      {/* Always in the page (empty = hidden) so screen readers hear "Saved" when it changes. */}
      <p className="tk-status-line" role="status" aria-live="polite">
        {task && !error ? saved : ""}
      </p>
      {task && error && (
        <p className="tk-status-line is-error" role="alert">
          {error}
        </p>
      )}
      {loadError ? (
        <div className="dlg">
          <p className="tk-error" role="alert">
            {loadError}
          </p>
          <div className="dlg-actions">
            <button type="button" className="btn btn-quiet" onClick={onClose}>
              Close
            </button>
            <button type="button" className="btn btn-primary" onClick={() => load()}>
              Try again
            </button>
          </div>
        </div>
      ) : !task ? (
        <div className="dlg">
          <p className="tk-muted" role="status">
            Opening the task…
          </p>
        </div>
      ) : (
        <div className="dlg tk-detail">
          <div className="tk-detail-main">
            <section className="tk-section" aria-labelledby="tk-desc">
              <div className="tk-section-head">
                <h3 id="tk-desc">Description</h3>
                {!editingDetails && task.details && (
                  <button
                    type="button"
                    className="tk-link"
                    onClick={() => {
                      setDetails(task.details);
                      setEditingDetails(true);
                    }}
                  >
                    Edit
                  </button>
                )}
              </div>
              {editingDetails ? (
                <div className="tk-edit-block">
                  <label className="sr-only" htmlFor="tk-details">
                    Description
                  </label>
                  <textarea id="tk-details" rows={8} maxLength={8000} value={details} onChange={(e) => setDetails(e.target.value)} autoFocus />
                  <div className="tk-row-end">
                    <button type="button" className="btn btn-quiet" onClick={() => setEditingDetails(false)}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={async () => {
                        // A failed save keeps the editor open with what was typed.
                        if (await save({ details }, "Description saved")) setEditingDetails(false);
                      }}
                    >
                      Save
                    </button>
                  </div>
                </div>
              ) : task.details ? (
                <p className="tk-details">
                  <MentionText text={task.details} people={people} />
                </p>
              ) : (
                <button
                  type="button"
                  className="tk-placeholder"
                  onClick={() => {
                    setDetails("");
                    setEditingDetails(true);
                  }}
                >
                  Add a description…
                </button>
              )}
            </section>

            <section className="tk-section" aria-labelledby="tk-checks">
              <div className="tk-section-head">
                <h3 id="tk-checks">
                  Checklist {task.checklist.length > 0 && <small>{task.checklist.filter((c) => c.done).length}/{task.checklist.length}</small>}
                </h3>
              </div>
              {task.checklist.length > 0 && (
                <>
                  <div className="tk-progress" aria-hidden="true">
                    <span style={{ width: `${(task.checklist.filter((c) => c.done).length / task.checklist.length) * 100}%` }} />
                  </div>
                  <ul className="tk-checklist">
                    {task.checklist.map((item) => (
                      <li key={item.id} className={item.done ? "is-done" : ""}>
                        <label>
                          <input
                            type="checkbox"
                            checked={item.done}
                            onChange={() => setChecklist(task.checklist.map((c) => (c.id === item.id ? { ...c, done: !c.done } : c)))}
                          />
                          <span>{item.text}</span>
                        </label>
                        <button type="button" aria-label={`Remove “${item.text}”`} onClick={() => setChecklist(task.checklist.filter((c) => c.id !== item.id))}>
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {task.checklist.length < 40 && (
                <form
                  className="tk-check-add"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const text = newCheck.trim();
                    if (!text) return;
                    setChecklist([...task.checklist, { id: newId(), text, done: false }]);
                    setNewCheck("");
                  }}
                >
                  <label className="sr-only" htmlFor="tk-check-new">
                    Add a checklist line
                  </label>
                  <input id="tk-check-new" maxLength={200} value={newCheck} onChange={(e) => setNewCheck(e.target.value)} placeholder="Add a step or a check (e.g. “Works on iPhone”)" />
                  <button type="submit" className="btn btn-quiet" disabled={!newCheck.trim()}>
                    Add
                  </button>
                </form>
              )}
            </section>

            <section
              className="tk-section"
              aria-labelledby="tk-files"
              onPaste={(e) => {
                if (e.clipboardData.files.length && !(e.target as HTMLElement).closest("textarea, input")) {
                  e.preventDefault();
                  void addFiles(e.clipboardData.files);
                }
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void addFiles(e.dataTransfer.files);
              }}
            >
              <div className="tk-section-head">
                <h3 id="tk-files">Files {taskFiles.length > 0 && <small>({taskFiles.length})</small>}</h3>
                <label className="tk-link tk-file-pick">
                  + Add files
                  <input type="file" className="tk-file-input" accept={FILE_ACCEPT} multiple onChange={(e) => void addFiles(takeFiles(e.target))} />
                </label>
              </div>
              {taskFiles.length ? (
                <FileTiles files={taskFiles} people={people} meId={meId} canRemoveAll={isSuper} onRemove={removeFile} />
              ) : (
                <p className="tk-muted">Screenshots, screen recordings (up to 50 MB) or PDFs. Drop them here.</p>
              )}
              {progress && (
                <p className="tk-muted" role="status">
                  {progress}
                </p>
              )}
            </section>

            <section className="tk-section" aria-labelledby="tk-activity">
              <h3 id="tk-activity">Activity</h3>
              <Timeline
                comments={comments}
                events={events}
                files={files}
                people={people}
                projects={projects}
                meId={meId}
                isSuper={isSuper}
                onRemoveFile={removeFile}
                onEdit={async (c, text, mentions) => {
                  try {
                    const { comment } = await tasksApi.editComment(c.id, text, mentions);
                    setComments((old) => old.map((x) => (x.id === c.id ? comment : x)));
                    return true;
                  } catch (reason) {
                    setError(say(reason, "The comment couldn't be saved. Try again."));
                    return false;
                  }
                }}
                onDelete={async (c) => {
                  try {
                    await tasksApi.removeComment(c.id);
                    setComments((old) => old.filter((x) => x.id !== c.id));
                    setFiles((old) => old.filter((f) => f.commentId !== c.id));
                  } catch (reason) {
                    setError(say(reason, "The comment couldn't be deleted. Try again."));
                  }
                }}
              />
              <Composer
                people={people}
                meId={meId}
                busy={sending}
                draftKey={accountDraftKey(meId, `task-comment.${task.id}`)}
                onSend={async (text, mentions, staged) => {
                  setSending(true);
                  setError("");
                  try {
                    const { comment } = await tasksApi.comment(task.id, text, mentions, staged.length > 0);
                    setComments((old) => [...old, comment]);
                    if (staged.length) {
                      const { saved: rows, failed } = await uploadAll(task.id, staged, comment.id, setProgress);
                      setFiles((old) => [...old, ...rows]);
                      if (failed) setError(`${failed} file${failed > 1 ? "s" : ""} didn't upload. Add ${failed > 1 ? "them" : "it"} again.`);
                      // Only files, and none arrived: don't leave an empty comment behind.
                      if (!rows.length && !text.trim()) {
                        setComments((old) => old.filter((c) => c.id !== comment.id));
                        tasksApi.removeComment(comment.id).catch(() => undefined);
                        return false;
                      }
                    }
                    onChanged({ ...task, comments: comments.length + 1, updatedAt: new Date().toISOString(), unseen: false });
                    return true;
                  } catch (reason) {
                    setError(say(reason, "The comment couldn't be sent. Try again."));
                    return false;
                  } finally {
                    setSending(false);
                  }
                }}
              />
            </section>
          </div>

          <aside className="tk-detail-side" aria-label="Task details">
            <div className="tk-props">
              <label className="tk-prop">
                <span>Step</span>
                <select value={task.status} onChange={(e) => void save({ status: e.target.value as Task["status"] }, "Moved")}>
                  {STATUSES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="tk-prop tk-prop-people">
                <PeoplePicker label="For" people={people} value={task.assigneeIds} onChange={(ids) => void save({ assigneeIds: ids }, "People saved")} />
              </div>
              <label className="tk-prop">
                <span>Priority</span>
                <select value={task.priority} onChange={(e) => void save({ priority: e.target.value as Task["priority"] })}>
                  {PRIORITIES.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="tk-prop">
                <span>Type</span>
                <select
                  value={task.kind}
                  disabled={!!project?.onlyKind}
                  title={project?.onlyKind ? `${project.name} only takes ${KIND_PLURAL[project.onlyKind]}.` : undefined}
                  onChange={(e) => void save({ kind: e.target.value as Task["kind"] })}
                >
                  {KINDS.map((k) => (
                    <option key={k.key} value={k.key}>
                      {k.label}
                    </option>
                  ))}
                </select>
              </label>
              {project?.onlyKind && <p className="tk-prop-note">{project.name} only takes {KIND_PLURAL[project.onlyKind]}.</p>}
              <label className="tk-prop">
                <span>Group</span>
                <select value={task.projectId ?? ""} onChange={(e) => void save({ projectId: e.target.value || null, listId: null }, "Moved")}>
                  <option value="">No group</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              {!!project?.lists.length && (
                <label className="tk-prop">
                  <span>List</span>
                  <select value={task.listId ?? ""} onChange={(e) => void save({ listId: e.target.value || null }, "Moved")}>
                    <option value="">No list</option>
                    {project.lists.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="tk-prop">
                <span>Start</span>
                <input type="date" value={task.startOn ?? ""} max={task.dueOn ?? undefined} onChange={(e) => void save({ startOn: e.target.value || null })} />
              </label>
              <label className={`tk-prop is-due-${dueState(task)}`}>
                <span>Due</span>
                <input type="date" value={task.dueOn ?? ""} min={task.startOn ?? undefined} onChange={(e) => void save({ dueOn: e.target.value || null })} />
              </label>
              <label className="tk-prop">
                <span>Area</span>
                <input
                  maxLength={60}
                  value={area}
                  placeholder="Optional"
                  onChange={(e) => setArea(e.target.value)}
                  onBlur={() => area.trim() !== task.area && void save({ area: area.trim() })}
                />
              </label>
            </div>
            <p className="tk-facts">
              Reported by {personName(people, task.createdBy)}, {fmtDateTime(task.createdAt)}
              {task.doneAt && (
                <>
                  <br />
                  Done {fmtDateTime(task.doneAt)}
                </>
              )}
            </p>
            <div className="tk-side-actions">
              <button type="button" className="tk-link" onClick={copyLink}>
                Copy link
              </button>
              <button type="button" className="tk-link" onClick={() => void copyText()}>
                Copy text
              </button>
              <button type="button" className="tk-link" onClick={duplicate} disabled={copying}>
                {copying ? "Copying…" : "Duplicate"}
              </button>
              {canDelete && (
                <button type="button" className="tk-link is-danger" onClick={remove}>
                  Delete
                </button>
              )}
            </div>
          </aside>
        </div>
      )}
    </Modal>
  );
}
