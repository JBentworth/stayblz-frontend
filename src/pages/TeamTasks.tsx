import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../auth";
import { canUse } from "../components/account/roles";
import { fmtDate } from "../appTime";
import { NewTaskDialog, TaskDialog, dueText } from "../components/tasks/TaskDialog";
import {
  KINDS,
  PRIORITIES,
  PRIORITY_RANK,
  STATUSES,
  tasksApi,
  type Task,
  type TaskPerson,
  type TaskStatus,
} from "../components/tasks/tasksApi";
import "../components/tasks/tasks.css";

/**
 * Team tasks (2026-12-10, admins + QA only): QA report what they found, give it a priority and a person, add
 * screenshots; the team comments and moves each card To do → Doing → To push → Done. `?task=<id>` opens one (alerts
 * link there).
 */
export default function TeamTasks() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [people, setPeople] = useState<TaskPerson[]>([]);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const [who, setWho] = useState("all");
  const [priority, setPriority] = useState("all");
  const [kind, setKind] = useState("all");
  const [hideOldDone, setHideOldDone] = useState(true);
  const openId = params.get("task");
  const meId = user?.id ?? "";

  const load = useCallback(() => {
    setError("");
    tasksApi
      .list()
      .then((data) => {
        setTasks(data.tasks);
        setPeople(data.people);
      })
      .catch(() => setError("Tasks couldn't be loaded. Check your connection and try again."));
  }, []);
  useEffect(() => {
    load();
    // Others move cards too: refresh every minute while the page is open and visible.
    const t = window.setInterval(() => document.visibilityState === "visible" && load(), 60_000);
    return () => window.clearInterval(t);
  }, [load]);

  const open = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("task", id);
    else next.delete("task");
    setParams(next, { replace: !id });
  };
  const upsert = (task: Task) =>
    setTasks((old) => {
      const list = old ?? [];
      return list.some((t) => t.id === task.id) ? list.map((t) => (t.id === task.id ? { ...t, ...task } : t)) : [task, ...list];
    });

  async function move(task: Task, status: TaskStatus) {
    if (task.status === status) return;
    const before = task;
    upsert({ ...task, status });
    try {
      const { task: next } = await tasksApi.update(task.id, { status });
      upsert(next);
    } catch {
      upsert(before);
      setError(`Task #${task.number} couldn't be moved. Try again.`);
    }
  }

  const name = (id: string | null) => people.find((p) => p.id === id)?.name ?? (id ? "Former admin" : "");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const weekAgo = Date.now() - 7 * 86_400_000;
    return (tasks ?? [])
      .filter((t) => (who === "all" ? true : who === "mine" ? t.assigneeId === meId : who === "none" ? !t.assigneeId : who === "reported" ? t.createdBy === meId : t.assigneeId === who))
      .filter((t) => priority === "all" || t.priority === priority)
      .filter((t) => kind === "all" || t.kind === kind)
      .filter((t) => !hideOldDone || t.status !== "done" || Date.parse(t.doneAt ?? t.updatedAt) > weekAgo)
      .filter((t) => !q || `#${t.number} ${t.title} ${t.details} ${t.area}`.toLowerCase().includes(q))
      .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }, [tasks, query, who, priority, kind, hideOldDone, meId]);
  const counts = useMemo(() => {
    const open = (tasks ?? []).filter((t) => t.status !== "done");
    return {
      open: open.length,
      urgent: open.filter((t) => t.priority === "urgent").length,
      mine: open.filter((t) => t.assigneeId === meId).length,
    };
  }, [tasks, meId]);

  return (
    <div className="tk-page">
      <header className="tk-head">
        <div>
          <p className="tk-kicker">For admins and QA</p>
          <h1>Team tasks</h1>
          <p className="tk-muted">
            {tasks
              ? `${counts.open} open · ${counts.urgent} urgent · ${counts.mine} for you`
              : "Report what you found, give it to someone, and follow it to Done."}
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)} disabled={!tasks}>
          + New task
        </button>
      </header>

      <div className="tk-filters gx-glass" role="search">
        <label className="tk-search">
          <span className="sr-only">Search tasks</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tasks or #number" />
        </label>
        <label>
          <span className="sr-only">Who</span>
          <select value={who} onChange={(e) => setWho(e.target.value)} aria-label="Who">
            <option value="all">Everyone</option>
            <option value="mine">For me</option>
            <option value="reported">Reported by me</option>
            <option value="none">Not given to anyone</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Priority</span>
          <select value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority">
            <option value="all">Any priority</option>
            {PRIORITIES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Type</span>
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type">
            <option value="all">Any type</option>
            {KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
          </select>
        </label>
        <label className="tk-check">
          <input type="checkbox" checked={hideOldDone} onChange={(e) => setHideOldDone(e.target.checked)} />
          Hide Done older than a week
        </label>
      </div>

      {error && (
        <p className="tk-error" role="alert">
          {error}{" "}
          <button type="button" className="btn btn-quiet" onClick={load}>Try again</button>
        </p>
      )}

      {!tasks && !error ? (
        <p className="tk-muted" role="status">Loading tasks…</p>
      ) : tasks ? (
        <div className="tk-board">
          {STATUSES.map((column) => {
            const list = shown.filter((t) => t.status === column.key);
            return (
              <section
                key={column.key}
                className={`tk-col gx-glass is-${column.key}`}
                aria-labelledby={`tk-col-${column.key}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const task = tasks.find((t) => t.id === e.dataTransfer.getData("text/task"));
                  if (task) void move(task, column.key);
                }}
              >
                <h2 id={`tk-col-${column.key}`}>
                  {column.label} <span className="tk-count">{list.length}</span>
                </h2>
                {list.length === 0 ? (
                  <p className="tk-empty">{tasks.length === 0 && column.key === "todo" ? "No tasks yet. Make the first one with + New task." : "Nothing here."}</p>
                ) : (
                  <ul className="tk-cards">
                    {list.map((t) => (
                      <li
                        key={t.id}
                        className={`tk-card is-${t.priority}`}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData("text/task", t.id)}
                      >
                        <button type="button" className="tk-card-open" onClick={() => open(t.id)}>
                          <span className="tk-card-top">
                            <span className="tk-num">#{t.number}</span>
                            <span className={`tk-pill is-${t.priority}`}>{PRIORITIES.find((p) => p.key === t.priority)?.label}</span>
                            <span className="tk-pill is-kind">{KINDS.find((k) => k.key === t.kind)?.label}</span>
                            {t.area && <span className="tk-pill is-area">{t.area}</span>}
                          </span>
                          <span className="tk-card-title">{t.title}</span>
                          <span className="tk-card-foot">
                            <span>{t.assigneeId ? name(t.assigneeId) : "Nobody yet"}</span>
                            {t.dueOn && <span title="Due">Due {dueText(t.dueOn)}</span>}
                            {(t.comments ?? 0) > 0 && <span aria-label={`${t.comments} comments`}>💬 {t.comments}</span>}
                            {(t.files ?? 0) > 0 && <span aria-label={`${t.files} screenshots`}>🖼 {t.files}</span>}
                            <span className="tk-muted">{fmtDate(t.updatedAt, { month: "short", day: "numeric" })}</span>
                          </span>
                        </button>
                        <label className="tk-move">
                          <span className="sr-only">Move #{t.number} to</span>
                          <select value={t.status} onChange={(e) => void move(t, e.target.value as TaskStatus)} aria-label={`Move #${t.number} to`}>
                            {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                          </select>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      ) : null}

      {creating && (
        <NewTaskDialog
          people={people}
          onClose={() => setCreating(false)}
          onCreated={(task) => {
            upsert(task);
            setCreating(false);
          }}
        />
      )}
      {openId && tasks && (
        <TaskDialog
          key={openId}
          taskId={openId}
          people={people}
          meId={meId}
          canDeleteAll={canUse(user, "superadmin")}
          onClose={() => open(null)}
          onChanged={upsert}
          onDeleted={(id) => {
            setTasks((old) => (old ?? []).filter((t) => t.id !== id));
            open(null);
          }}
        />
      )}
    </div>
  );
}
