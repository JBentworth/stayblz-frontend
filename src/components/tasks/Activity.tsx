import { useMemo, useRef, useState, type ClipboardEvent, type FormEvent } from "react";
import { fmtDateTime } from "../../appTime";
import { useConfirm } from "../ui/Confirm";
import { useDraft } from "../ui/useDraft";
import { FILE_ACCEPT, fileProblem, kindLabel, priorityLabel, statusLabel, type Project, type TaskComment, type TaskEvent, type TaskFile, type TaskPerson } from "./tasksApi";
import { Face, MentionText, dayText, personName, takeFiles } from "./taskBits";
import { FileTiles, StagedFiles } from "./TaskFiles";

/** One line of history in plain words. */
function eventWords(e: TaskEvent, projects: Project[]) {
  const project = (id: string) => (id ? projects.find((p) => p.id === id)?.name ?? "a deleted group" : "no group");
  const list = (id: string) => (id ? projects.flatMap((p) => p.lists).find((l) => l.id === id)?.name ?? "a deleted list" : "");
  switch (e.kind) {
    case "created":
      return "made this task";
    case "status":
      return `moved it from ${statusLabel(e.from)} to ${statusLabel(e.to)}`;
    case "priority":
      return `changed the priority to ${priorityLabel(e.to)}`;
    case "due":
      return e.to ? `set the due date to ${dayText(e.to)}` : "removed the due date";
    case "project":
      return `moved it to ${project(e.to)}`;
    case "list":
      return e.to ? `put it in the list ${list(e.to)}` : "took it out of its list";
    case "kind":
      return `changed the type to ${kindLabel(e.to)}`;
    case "title":
      return `renamed it “${e.to}”`;
    case "people":
      return e.to ? `gave it to ${e.to}` : "took everyone off it";
  }
}

/** "@Ann Archer" still in the text → keep Ann's mention; removed from the text → drop it. */
const keptMentions = (text: string, ids: Set<string>, people: TaskPerson[]) =>
  [...ids].filter((id) => text.includes(`@${personName(people, id)}`));

export function Composer({
  people,
  meId,
  busy,
  initial = "",
  initialMentions = [],
  allowFiles = true,
  submitLabel = "Comment",
  draftKey = null,
  onSend,
  onCancel,
}: {
  people: TaskPerson[];
  meId: string;
  busy?: boolean;
  initial?: string;
  initialMentions?: string[];
  allowFiles?: boolean;
  submitLabel?: string;
  /** Keeps unsent typing (accountDraftKey(...)): a closed task still has your half-written comment. */
  draftKey?: string | null;
  onSend: (text: string, mentions: string[], files: File[]) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [text, setText, clearText, restored] = useDraft(draftKey, initial, { delayMs: 0 });
  const [files, setFiles] = useState<File[]>([]);
  const [problem, setProblem] = useState("");
  const [mentions] = useState(() => new Set(initialMentions));
  const [query, setQuery] = useState<string | null>(null);
  const [pick, setPick] = useState(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const suggestions = useMemo(() => {
    if (query === null) return [];
    const q = query.toLowerCase();
    return people.filter((p) => p.id !== meId && p.name.toLowerCase().includes(q)).slice(0, 6);
  }, [query, people, meId]);

  const addFiles = (list: FileList | File[]) => {
    const ok: File[] = [];
    for (const f of Array.from(list)) {
      const why = fileProblem(f);
      if (why) setProblem(why);
      else ok.push(f);
    }
    if (ok.length) {
      setProblem("");
      setFiles((old) => [...old, ...ok].slice(0, 10));
    }
  };
  const readQuery = (value: string, caret: number) => {
    const m = /(?:^|\s)@([^\s@]{0,20}(?: [^\s@]{0,20})?)$/.exec(value.slice(0, caret));
    setQuery(m ? m[1] : null);
    setPick(0);
  };
  const choose = (person: TaskPerson) => {
    const el = box.current;
    const caret = el?.selectionStart ?? text.length;
    const before = text.slice(0, caret).replace(/@([^\s@]{0,20}(?: [^\s@]{0,20})?)$/, `@${person.name} `);
    const next = before + text.slice(caret);
    mentions.add(person.id);
    setText(next);
    setQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(before.length, before.length);
    });
  };
  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (busy || (!text.trim() && !files.length)) return;
    const ok = await onSend(text.trim(), keptMentions(text, mentions, people), files);
    if (ok) {
      clearText();
      setFiles([]);
      mentions.clear();
    }
  }
  const onPaste = (e: ClipboardEvent) => {
    if (allowFiles && e.clipboardData.files.length) {
      e.preventDefault();
      addFiles(e.clipboardData.files);
    }
  };

  return (
    <form
      className="tk-composer"
      onSubmit={submit}
      onDragOver={(e) => allowFiles && e.preventDefault()}
      onDrop={(e) => {
        if (!allowFiles) return;
        e.preventDefault();
        addFiles(e.dataTransfer.files);
      }}
    >
      <label className="sr-only" htmlFor={`tk-composer-${submitLabel}`}>
        {submitLabel === "Comment" ? "Write a comment" : "Edit your comment"}
      </label>
      <div className="tk-composer-box">
        <textarea
          id={`tk-composer-${submitLabel}`}
          ref={box}
          rows={submitLabel === "Comment" ? 2 : 3}
          maxLength={4000}
          value={text}
          placeholder="Write a comment… type @ to mention someone"
          onPaste={onPaste}
          onChange={(e) => {
            setText(e.target.value);
            readQuery(e.target.value, e.target.selectionStart);
          }}
          onKeyDown={(e) => {
            if (suggestions.length) {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setPick((n) => (n + (e.key === "ArrowDown" ? 1 : suggestions.length - 1)) % suggestions.length);
                return;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                choose(suggestions[pick] ?? suggestions[0]);
                return;
              }
              if (e.key === "Escape") {
                e.stopPropagation();
                setQuery(null);
                return;
              }
            }
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void submit();
          }}
          aria-autocomplete="list"
          aria-expanded={suggestions.length > 0}
          aria-controls="tk-mention-list"
        />
        {suggestions.length > 0 && (
          <ul className="tk-suggest" id="tk-mention-list" role="listbox" aria-label="Mention someone">
            {suggestions.map((p, i) => (
              <li key={p.id} role="option" aria-selected={i === pick}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(p)}>
                  <Face person={p} size={22} /> {p.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {restored && text && <p className="tk-muted tk-hint">We kept what you typed.</p>}
      <StagedFiles files={files} onChange={setFiles} />
      {problem && (
        <p className="tk-error" role="alert">
          {problem}
        </p>
      )}
      <div className="tk-composer-actions">
        {allowFiles && (
          <label className="btn btn-quiet tk-attach">
            Attach
            <input type="file" className="tk-file-input" accept={FILE_ACCEPT} multiple onChange={(e) => addFiles(takeFiles(e.target))} />
          </label>
        )}
        <span className="tk-muted tk-hint">{allowFiles ? "Paste or drop screenshots · Ctrl+Enter sends" : "Ctrl+Enter saves"}</span>
        {onCancel && (
          <button type="button" className="btn btn-quiet" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy || (!text.trim() && !files.length)}>
          {busy ? "Sending…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

/** Comments and history, oldest first, with each comment's files. */
export function Timeline({
  comments,
  events,
  files,
  people,
  projects,
  meId,
  isSuper,
  onEdit,
  onDelete,
  onRemoveFile,
}: {
  comments: TaskComment[];
  events: TaskEvent[];
  files: TaskFile[];
  people: TaskPerson[];
  projects: Project[];
  meId: string;
  isSuper: boolean;
  onEdit: (comment: TaskComment, text: string, mentions: string[]) => Promise<boolean>;
  onDelete: (comment: TaskComment) => void;
  onRemoveFile: (file: TaskFile) => void;
}) {
  const confirm = useConfirm();
  const [editing, setEditing] = useState<string | null>(null);
  const items = useMemo(
    () =>
      [
        ...comments.map((c) => ({ at: c.createdAt, comment: c, event: null as TaskEvent | null })),
        ...events.map((e) => ({ at: e.createdAt, comment: null as TaskComment | null, event: e })),
      ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
    [comments, events],
  );
  if (!items.length) return <p className="tk-muted">Nothing yet.</p>;
  return (
    <ol className="tk-timeline">
      {items.map(({ comment: c, event: e }) =>
        e ? (
          <li key={`e-${e.id}`} className="tk-event">
            <span className="tk-event-dot" aria-hidden="true" />
            <span>
              <strong>{personName(people, e.actorId)}</strong> {eventWords(e, projects)}
              <span className="tk-muted"> · {fmtDateTime(e.createdAt)}</span>
            </span>
          </li>
        ) : c ? (
          <li key={`c-${c.id}`} className={`tk-comment${c.authorId === meId ? " is-mine" : ""}`}>
            <Face person={{ id: c.authorId ?? "gone", name: personName(people, c.authorId) }} />
            <div className="tk-comment-main">
              <p className="tk-comment-head">
                <strong>{personName(people, c.authorId)}</strong>{" "}
                <span className="tk-muted">
                  {fmtDateTime(c.createdAt)}
                  {c.editedAt ? " · edited" : ""}
                </span>
              </p>
              {editing === c.id ? (
                <Composer
                  people={people}
                  meId={meId}
                  initial={c.body}
                  initialMentions={c.mentions}
                  allowFiles={false}
                  submitLabel="Save"
                  onCancel={() => setEditing(null)}
                  onSend={async (text, mentions) => {
                    if (!text) return false;
                    const ok = await onEdit(c, text, mentions);
                    if (ok) setEditing(null);
                    return ok;
                  }}
                />
              ) : (
                c.body && (
                  <p className="tk-comment-body">
                    <MentionText text={c.body} people={people} />
                  </p>
                )
              )}
              <FileTiles
                files={files.filter((f) => f.commentId === c.id)}
                people={people}
                meId={meId}
                canRemoveAll={isSuper}
                onRemove={onRemoveFile}
              />
              {editing !== c.id && (c.authorId === meId || isSuper) && (
                <p className="tk-comment-tools">
                  {c.authorId === meId && (
                    <button type="button" className="tk-link" onClick={() => setEditing(c.id)}>
                      Edit
                    </button>
                  )}
                  <button
                    type="button"
                    className="tk-link"
                    onClick={async () => {
                      if (await confirm({ title: "Delete this comment?", message: "Its files are deleted too.", confirmLabel: "Delete comment", tone: "danger" }))
                        onDelete(c);
                    }}
                  >
                    Delete
                  </button>
                </p>
              )}
            </div>
          </li>
        ) : null,
      )}
    </ol>
  );
}
