import { useEffect, useMemo, useState } from "react";
import { fmtDate, fmtDateTime } from "../../appTime";
import { useConfirm } from "../ui/Confirm";
import {
  KINDS,
  PRIORITIES,
  PRIORITY_RANK,
  STATUSES,
  STATUS_RANK,
  kindLabel,
  priorityLabel,
  statusLabel,
  tasksApi,
  type Mention,
  type Project,
  type Task,
  type TaskPerson,
  type TaskPriority,
  type TaskStatus,
} from "./tasksApi";
import { CheckIcon, ClipIcon, CommentIcon, DueChip, Faces, MentionText, MoveIcon, ProjectTag, StepGlyph, dueState, personName } from "./taskBits";
import { say } from "./TaskDialog";

/** Views of the Team tasks board. Each gets the filtered tasks from pages/TeamTasks.tsx. */

interface Shared {
  people: TaskPerson[];
  projects: Project[];
  onOpen: (id: string) => void;
  onMove: (task: Task, status: TaskStatus) => void;
}

export function TaskCard({ task, people, projects, onOpen, onMove, showProject = true }: Shared & { task: Task; showProject?: boolean }) {
  const project = projects.find((p) => p.id === task.projectId);
  const list = project?.lists.find((l) => l.id === task.listId);
  const comments = task.comments ?? 0;
  const files = task.files ?? 0;
  return (
    <li
      className={`tk-card${task.unseen ? " is-unseen" : ""}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/task", task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
    >
      <button type="button" className="tk-card-open" onClick={() => onOpen(task.id)}>
        <span className="tk-card-title">
          {task.unseen && <span className="tk-unseen-dot" role="img" aria-label="New activity" />}
          {task.title}
        </span>
        <span className="tk-card-meta">
          <span className="tk-num">#{task.number}</span>
          {showProject ? <ProjectTag project={project} list={list} /> : list && <span>{list.name}</span>}
          <span>{kindLabel(task.kind)}</span>
          {task.area && <span>{task.area}</span>}
        </span>
        <span className="tk-card-foot">
          {(task.priority === "urgent" || task.priority === "high") && <span className={`tk-prio is-${task.priority}`}>{priorityLabel(task.priority)}</span>}
          <DueChip task={task} />
          {task.checks.total > 0 && (
            <span className={`tk-stat${task.checks.done === task.checks.total ? " is-full" : ""}`} aria-label={`Checklist ${task.checks.done} of ${task.checks.total} done`}>
              <CheckIcon />
              {task.checks.done}/{task.checks.total}
            </span>
          )}
          {comments > 0 && (
            <span className="tk-stat" aria-label={`${comments} comment${comments > 1 ? "s" : ""}`}>
              <CommentIcon />
              {comments}
            </span>
          )}
          {files > 0 && (
            <span className="tk-stat" aria-label={`${files} file${files > 1 ? "s" : ""}`}>
              <ClipIcon />
              {files}
            </span>
          )}
          {task.assigneeIds.length > 0 && (
            <span className="tk-card-faces">
              <Faces ids={task.assigneeIds} people={people} />
            </span>
          )}
        </span>
      </button>
      {/* Quick move: a native menu under a small button (keyboard + phone pickers for free). */}
      <label className="tk-move" title="Move to another step">
        <MoveIcon />
        <select value={task.status} onChange={(e) => onMove(task, e.target.value as TaskStatus)} aria-label={`Move #${task.number} to`}>
          {STATUSES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
    </li>
  );
}

/** Columns per step; drag a card or use its move menu. Later and Done fold away so the working steps fit the screen. */
export function BoardView({ tasks, allEmpty, ...shared }: Shared & { tasks: Task[]; allEmpty: boolean }) {
  const [showLater, setShowLater] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [over, setOver] = useState<string | null>(null);
  const later = tasks.filter((t) => t.status === "later").length;
  const done = tasks.filter((t) => t.status === "done").length;
  const columns = STATUSES.filter((s) => (s.key !== "later" || showLater) && (s.key !== "done" || showDone));
  return (
    <div className="tk-board-wrap">
      <div className="tk-board-toggles">
        <button type="button" className="tk-toggle" onClick={() => setShowLater((v) => !v)} aria-pressed={showLater}>
          Later <span className="tk-count">{later}</span>
        </button>
        <button type="button" className="tk-toggle" onClick={() => setShowDone((v) => !v)} aria-pressed={showDone} title="Finished in the last week. Everything finished is in the Done tab.">
          Done <span className="tk-count">{done}</span>
        </button>
      </div>
      <div className="tk-board" style={{ ["--tk-cols" as string]: String(columns.length) }}>
        {columns.map((column) => {
          const list = tasks.filter((t) => t.status === column.key);
          return (
            <section
              key={column.key}
              className={`tk-col is-${column.key}${over === column.key ? " is-over" : ""}`}
              aria-labelledby={`tk-col-${column.key}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(column.key);
              }}
              onDragLeave={(e) => {
                // Leaving for a card inside the column isn't leaving the column.
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((v) => (v === column.key ? null : v));
              }}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const task = tasks.find((t) => t.id === e.dataTransfer.getData("text/task"));
                if (task) shared.onMove(task, column.key);
              }}
            >
              <h2 id={`tk-col-${column.key}`} title={column.hint}>
                <StepGlyph status={column.key} />
                {column.label} <span className="tk-count">{list.length}</span>
              </h2>
              {list.length === 0 ? (
                <p className="tk-empty">{allEmpty && column.key === "todo" ? "No tasks yet. Make the first one with New task." : "Nothing here"}</p>
              ) : (
                <ul className="tk-cards">
                  {list.map((t) => (
                    <TaskCard key={t.id} task={t} {...shared} />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

type SortKey = "number" | "title" | "status" | "priority" | "due" | "updated" | "done";
export type GroupBy = "none" | "status" | "project" | "list" | "person" | "priority" | "kind";
export const GROUP_BY: { key: GroupBy; label: string }[] = [
  { key: "none", label: "No grouping" },
  { key: "status", label: "Step" },
  { key: "project", label: "Group" },
  { key: "list", label: "List" },
  { key: "person", label: "Person" },
  { key: "priority", label: "Priority" },
  { key: "kind", label: "Type" },
];
/** What the bulk bar can change on many tasks at once. */
export type BulkChange = { status?: TaskStatus; priority?: TaskPriority; projectId?: string | null; assigneeIds?: string[] } | "delete";

/**
 * A sortable table: every task on one screen, good for reviews and planning. Group the rows (by step, group, list,
 * person, priority or type), tick several and change them together. `done` = the Done tab (newest finished first).
 */
export function ListView({
  tasks,
  people,
  projects,
  onOpen,
  onBulk,
  done = false,
}: Shared & { tasks: Task[]; onBulk: (tasks: Task[], change: BulkChange) => Promise<void>; done?: boolean }) {
  const [sort, setSort] = useState<{ key: SortKey; up: boolean }>(done ? { key: "done", up: false } : { key: "priority", up: true });
  const [groupBy, setGroupBy] = useState<GroupBy>("none");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => {
    const value = (t: Task): number | string => {
      switch (sort.key) {
        case "number":
          return t.number;
        case "title":
          return t.title.toLowerCase();
        case "status":
          return STATUS_RANK[t.status];
        case "priority":
          return PRIORITY_RANK[t.priority] * 10 + STATUS_RANK[t.status] / 10;
        case "due":
          return t.dueOn ?? "9999";
        case "updated":
          return Date.parse(t.updatedAt);
        case "done":
          return Date.parse(t.doneAt ?? t.updatedAt);
      }
    };
    return [...tasks].sort((a, b) => {
      const x = value(a),
        y = value(b);
      return (x < y ? -1 : x > y ? 1 : 0) * (sort.up ? 1 : -1);
    });
  }, [tasks, sort]);
  // Ticks only for tasks still shown (a filter or a refresh may hide some).
  const chosen = rows.filter((t) => picked.has(t.id));
  useEffect(() => {
    setPicked((old) => {
      const keep = new Set([...old].filter((id) => tasks.some((t) => t.id === id)));
      return keep.size === old.size ? old : keep;
    });
  }, [tasks]);

  const sections = useMemo(() => groupRows(rows, groupBy, people, projects), [rows, groupBy, people, projects]);
  const toggle = (id: string) =>
    setPicked((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allOn = rows.length > 0 && chosen.length === rows.length;
  async function apply(change: BulkChange) {
    setBusy(true);
    await onBulk(chosen, change);
    setBusy(false);
    setPicked(new Set());
  }

  const head = (key: SortKey, text: string) => (
    <th scope="col" aria-sort={sort.key === key ? (sort.up ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => setSort((s) => ({ key, up: s.key === key ? !s.up : key !== "updated" && key !== "done" }))}>
        {text}
        {sort.key === key ? (sort.up ? " ↑" : " ↓") : ""}
      </button>
    </th>
  );
  if (!rows.length)
    return <p className="tk-empty-block">{done ? "Nothing finished matches. Finished tasks show up here." : "No tasks match."}</p>;
  return (
    <div className="tk-list">
      <div className="tk-list-bar">
        <label className="tk-inline">
          <span>Group by</span>
          <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)}>
            {GROUP_BY.map((g) => (
              <option key={g.key} value={g.key}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
        {chosen.length > 0 && <BulkBar count={chosen.length} projects={projects} busy={busy} onApply={apply} onClear={() => setPicked(new Set())} />}
      </div>
      <div className="tk-table-wrap">
        <table className="tk-table">
          <thead>
            <tr>
              <th scope="col" className="tk-tick">
                <input
                  type="checkbox"
                  aria-label={allOn ? "Untick all tasks" : "Tick all tasks shown"}
                  checked={allOn}
                  onChange={() => setPicked(allOn ? new Set() : new Set(rows.map((t) => t.id)))}
                />
              </th>
              {head("number", "#")}
              {head("title", "Task")}
              {head("status", "Step")}
              {head("priority", "Priority")}
              <th scope="col">For</th>
              {head("due", "Due")}
              {done ? head("done", "Finished") : head("updated", "Updated")}
            </tr>
          </thead>
          {sections.map((section) => (
            <tbody key={section.key}>
              {groupBy !== "none" && (
                <tr className="tk-group-row">
                  <th scope="rowgroup" colSpan={8}>
                    {section.label} <span className="tk-count">{section.rows.length}</span>
                  </th>
                </tr>
              )}
              {section.rows.map((t) => {
                const project = projects.find((p) => p.id === t.projectId);
                const list = project?.lists.find((l) => l.id === t.listId);
                return (
                  <tr key={t.id} className={`${t.unseen ? "is-unseen" : ""}${picked.has(t.id) ? " is-picked" : ""}`}>
                    <td className="tk-tick">
                      <input type="checkbox" aria-label={`Tick #${t.number}`} checked={picked.has(t.id)} onChange={() => toggle(t.id)} />
                    </td>
                    <td className="tk-num">#{t.number}</td>
                    <td>
                      <button type="button" className="tk-row-open" onClick={() => onOpen(t.id)}>
                        {t.unseen && <span className="tk-unseen-dot" role="img" aria-label="New activity" />}
                        {t.title}
                      </button>
                      <span className="tk-card-meta">
                        <ProjectTag project={project} list={list} />
                        <span>{kindLabel(t.kind)}</span>
                        {t.area && <span>{t.area}</span>}
                      </span>
                    </td>
                    <td>
                      <span className="tk-step">
                        <StepGlyph status={t.status} />
                        {statusLabel(t.status)}
                      </span>
                    </td>
                    <td>
                      <span className={`tk-prio is-${t.priority}`}>{priorityLabel(t.priority)}</span>
                    </td>
                    <td>
                      <Faces ids={t.assigneeIds} people={people} empty={<span className="tk-muted">—</span>} />
                    </td>
                    <td>{t.dueOn ? <DueChip task={t} /> : <span className="tk-muted">—</span>}</td>
                    <td className="tk-muted">{fmtDate(done ? t.doneAt ?? t.updatedAt : t.updatedAt, { month: "short", day: "numeric" })}</td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
}

/** Rows split into labelled sections, in a sensible order. A task with two people shows under both. */
function groupRows(rows: Task[], by: GroupBy, people: TaskPerson[], projects: Project[]) {
  if (by === "none") return [{ key: "all", label: "", rows }];
  const order: { key: string; label: string }[] =
    by === "status"
      ? STATUSES.map((s) => ({ key: s.key, label: s.label }))
      : by === "priority"
        ? PRIORITIES.map((p) => ({ key: p.key, label: p.label }))
        : by === "kind"
          ? KINDS.map((k) => ({ key: k.key, label: k.label }))
          : by === "project"
            ? [...projects.map((p) => ({ key: p.id, label: p.name })), { key: "", label: "No group" }]
            : by === "list"
              ? [
                  ...projects.flatMap((p) => p.lists.map((l) => ({ key: l.id, label: `${p.name} · ${l.name}` }))),
                  { key: "", label: "No list" },
                ]
              : [...people.map((p) => ({ key: p.id, label: p.name })), { key: "", label: "Nobody yet" }];
  const keysOf = (t: Task): string[] => {
    switch (by) {
      case "status":
        return [t.status];
      case "priority":
        return [t.priority];
      case "kind":
        return [t.kind];
      case "project":
        return [t.projectId ?? ""];
      case "list":
        return [t.listId ?? ""];
      case "person":
        return t.assigneeIds.length ? t.assigneeIds : [""];
    }
  };
  const buckets = new Map<string, Task[]>();
  for (const t of rows) for (const key of keysOf(t)) buckets.set(key, [...(buckets.get(key) ?? []), t]);
  const known = new Set(order.map((o) => o.key));
  // Someone who left the board, or a list that was deleted: still shown, never lost.
  for (const key of buckets.keys()) if (!known.has(key)) order.splice(order.length - 1, 0, { key, label: by === "person" ? "Someone not on the board" : "Other" });
  return order.filter((o) => buckets.has(o.key)).map((o) => ({ key: o.key || "none", label: o.label, rows: buckets.get(o.key)! }));
}

/** Change the ticked tasks together. Deleting asks first; the server still checks each one. */
function BulkBar({
  count,
  projects,
  busy,
  onApply,
  onClear,
}: {
  count: number;
  projects: Project[];
  busy: boolean;
  onApply: (change: BulkChange) => Promise<void>;
  onClear: () => void;
}) {
  const confirm = useConfirm();
  return (
    <div className="tk-bulk" role="group" aria-label={`${count} tasks ticked`}>
      <strong>{count} ticked</strong>
      <select aria-label="Move ticked tasks to" value="" disabled={busy} onChange={(e) => e.target.value && void onApply({ status: e.target.value as TaskStatus })}>
        <option value="">Move to…</option>
        {STATUSES.map((s) => (
          <option key={s.key} value={s.key}>
            {s.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Set priority of ticked tasks"
        value=""
        disabled={busy}
        onChange={(e) => e.target.value && void onApply({ priority: e.target.value as TaskPriority })}
      >
        <option value="">Priority…</option>
        {PRIORITIES.map((p) => (
          <option key={p.key} value={p.key}>
            {p.label}
          </option>
        ))}
      </select>
      <select
        aria-label="Put ticked tasks in a group"
        value=""
        disabled={busy}
        onChange={(e) => e.target.value && void onApply({ projectId: e.target.value === "none" ? null : e.target.value })}
      >
        <option value="">Group…</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
        <option value="none">No group</option>
      </select>
      <button
        type="button"
        className="btn btn-danger"
        disabled={busy}
        onClick={async () => {
          if (
            await confirm({
              title: `Delete ${count} task${count > 1 ? "s" : ""}?`,
              message: "Their comments, files and history are deleted too. You can only delete tasks you made.",
              confirmLabel: "Delete",
              tone: "danger",
            })
          )
            await onApply("delete");
        }}
      >
        Delete
      </button>
      <button type="button" className="btn btn-quiet" onClick={onClear} disabled={busy}>
        Untick
      </button>
      {busy && (
        <span className="tk-muted" role="status">
          Saving…
        </span>
      )}
    </div>
  );
}

/** Your work: what's late, due soon, the rest; and what you reported that's still open. */
export function MineView({ tasks, meId, ...shared }: Shared & { tasks: Task[]; meId: string }) {
  const open = tasks.filter((t) => t.status !== "done");
  const mine = open.filter((t) => t.assigneeIds.includes(meId));
  const groups: { key: string; title: string; list: Task[] }[] = [
    { key: "late", title: "Overdue", list: mine.filter((t) => dueState(t) === "late") },
    { key: "soon", title: "Due today and in the next 3 days", list: mine.filter((t) => ["today", "soon"].includes(dueState(t))) },
    { key: "check", title: "Waiting for your QA check", list: open.filter((t) => t.status === "check" && t.createdBy === meId) },
    { key: "rest", title: "Everything else for you", list: mine.filter((t) => ["later", "none"].includes(dueState(t))) },
    { key: "reported", title: "You reported (still open)", list: open.filter((t) => t.createdBy === meId && !t.assigneeIds.includes(meId) && t.status !== "check") },
  ];
  const sortList = (list: Task[]) =>
    [...list].sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999"));
  if (groups.every((g) => !g.list.length))
    return <p className="tk-empty-block">Nothing for you right now. Tasks given to you, and open tasks you reported, show up here.</p>;
  return (
    <div className="tk-mine">
      {groups
        .filter((g) => g.list.length)
        .map((g) => (
          <section key={g.key} className={`tk-group is-${g.key}`} aria-labelledby={`tk-mine-${g.key}`}>
            <h2 id={`tk-mine-${g.key}`}>
              {g.title} <span className="tk-count">{g.list.length}</span>
            </h2>
            <ul className="tk-cards tk-cards-grid">
              {sortList(g.list).map((t) => (
                <TaskCard key={t.id} task={t} {...shared} />
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}

/** Comments that @mention you, newest first. */
export function MentionsView({ people, onOpen }: Pick<Shared, "people" | "onOpen">) {
  const [list, setList] = useState<Mention[] | null>(null);
  const [error, setError] = useState("");
  const load = () => {
    setError("");
    tasksApi
      .mentions()
      .then((d) => setList(d.mentions))
      .catch((reason) => setError(say(reason, "Mentions couldn't be loaded. Try again.")));
  };
  useEffect(load, []);
  if (error)
    return (
      <p className="tk-error tk-empty-block" role="alert">
        {error}{" "}
        <button type="button" className="btn btn-quiet" onClick={load}>
          Try again
        </button>
      </p>
    );
  if (!list)
    return (
      <p className="tk-empty-block" role="status">
        Loading mentions…
      </p>
    );
  if (!list.length) return <p className="tk-empty-block">No one has mentioned you yet. When someone writes @ and your name in a comment, it shows here.</p>;
  return (
    <ul className="tk-mentions">
      {list.map((m) => (
        <li key={m.id}>
          <button type="button" onClick={() => onOpen(m.task.id)}>
            <span className="tk-mention-head">
              <strong>{personName(people, m.authorId)}</strong> on <span className="tk-num">#{m.task.number}</span> {m.task.title}
              <span className="tk-muted"> · {fmtDateTime(m.createdAt)}</span>
            </span>
            <span className="tk-mention-body">
              <MentionText text={m.body} people={people} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
