import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../auth";
import { canUse } from "../components/account/roles";
import { TaskDialog } from "../components/tasks/TaskDialog";
import { NewTaskDialog } from "../components/tasks/NewTaskDialog";
import { ArrangeGroups, MembersDialog, ProjectDialog } from "../components/tasks/BoardSettings";
import { BoardView, ListView, MentionsView, MineView, type BulkChange } from "../components/tasks/views";
import { PlusIcon, SearchIcon, dueState } from "../components/tasks/taskBits";
import { say } from "../components/tasks/TaskDialog";
import { peekVisit, rememberVisit, teamTasksVisitKey } from "../visitCache";
import {
  KINDS,
  KIND_PLURAL,
  PRIORITIES,
  PRIORITY_RANK,
  setFileLimits,
  tasksApi,
  type Project,
  type Task,
  type TaskPerson,
  type TaskStatus,
} from "../components/tasks/tasksApi";
import "../components/tasks/tasks.css";

type View = "board" | "list" | "mine" | "done" | "mentions";
const VIEWS: { key: View; label: string }[] = [
  { key: "board", label: "Board" },
  { key: "list", label: "List" },
  { key: "mine", label: "My work" },
  { key: "done", label: "Done" },
  { key: "mentions", label: "Mentions" },
];
type CardSort = "priority" | "due" | "newest" | "updated";
const CARD_SORTS: { key: CardSort; label: string }[] = [
  { key: "priority", label: "Priority first" },
  { key: "due", label: "Due soonest" },
  { key: "newest", label: "Newest" },
  { key: "updated", label: "Recently changed" },
];
const typing = (el: Element | null) => !!el && (el.matches("input, textarea, select, [contenteditable='true']") || !!el.closest("[role=dialog]"));

/**
 * Team tasks (v1 2026-12-10, v2 2026-12-11): the Stayblz team's project board for admins and the people an admin
 * adds (QA, bosses). Groups (with lists inside) on the left, five views (Board, List, My work, Done, Mentions), one
 * dialog per task. URL: ?task=<id> opens a task (alerts link there), ?view=, ?project= and ?list= keep your place.
 * Keys: N = new task, / = search.
 */
export default function TeamTasks() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tasksKey = teamTasksVisitKey();
  const heldTasks = peekVisit<{ tasks: Task[]; people: TaskPerson[]; projects: Project[]; canManage: boolean; fileLimits?: Parameters<typeof setFileLimits>[0] }>(tasksKey);
  const [tasks, setTasks] = useState<Task[] | null>(() => heldTasks?.tasks ?? null);
  const [people, setPeople] = useState<TaskPerson[]>(() => heldTasks?.people ?? []);
  const [projects, setProjects] = useState<Project[]>(() => heldTasks?.projects ?? []);
  const [canManage, setCanManage] = useState(() => heldTasks?.canManage ?? false);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [projectEdit, setProjectEdit] = useState<Project | "new" | null>(null);
  const [arranging, setArranging] = useState(false);
  const [cardSort, setCardSort] = useState<CardSort>("priority");
  const [notice, setNotice] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [who, setWho] = useState("all");
  const [priority, setPriority] = useState("all");
  const [kind, setKind] = useState("all");
  const [hideOldDone, setHideOldDone] = useState(true);
  const openId = params.get("task");
  const view = (VIEWS.some((v) => v.key === params.get("view")) ? params.get("view") : "board") as View;
  const projectId = params.get("project") ?? "all";
  const listId = params.get("list");
  const meId = user?.id ?? "";
  const isSuper = canUse(user, "superadmin");

  const load = useCallback((quiet = false) => {
    if (!quiet && !peekVisit(tasksKey)) setError("");
    tasksApi
      .list()
      .then((data) => {
        setTasks(data.tasks);
        setPeople(data.people);
        setProjects(data.projects);
        setCanManage(data.canManage);
        setFileLimits(data.fileLimits);
        rememberVisit(tasksKey, {
          tasks: data.tasks,
          people: data.people,
          projects: data.projects,
          canManage: data.canManage,
          fileLimits: data.fileLimits,
        });
        setError("");
      })
      // Keep what's on screen if a background refresh fails.
      .catch(() => {
        if (!peekVisit(tasksKey)) setError("Tasks couldn't be loaded. Check your connection and try again.");
      });
  }, [tasksKey]);
  useEffect(() => {
    const held = peekVisit<{ fileLimits?: Parameters<typeof setFileLimits>[0] }>(tasksKey);
    if (held?.fileLimits) setFileLimits(held.fileLimits);
    load(Boolean(held));
    // Others move cards too: refresh every 30 seconds while the page is visible, and on coming back to it.
    const t = window.setInterval(() => document.visibilityState === "visible" && load(true), 30_000);
    const back = () => document.visibilityState === "visible" && load(true);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", back);
    };
  }, [load]);

  const setParam = (key: string, value: string | null, push = false, also: Record<string, string | null> = {}) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries({ [key]: value, ...also })) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: !push });
  };
  const pickGroup = (id: string | null, list: string | null = null) => setParam("project", id, false, { list });
  const open = (id: string | null) => setParam("task", id, !!id);
  const upsert = (task: Task) =>
    setTasks((old) => {
      const list = old ?? [];
      return list.some((t) => t.id === task.id) ? list.map((t) => (t.id === task.id ? { ...t, ...task } : t)) : [task, ...list];
    });

  async function move(task: Task, status: TaskStatus) {
    if (task.status === status) return;
    upsert({ ...task, status });
    try {
      const { task: next } = await tasksApi.update(task.id, { status });
      upsert(next);
    } catch {
      upsert(task);
      setError(`Task #${task.number} couldn't be moved. Try again.`);
    }
  }

  /** Several ticked tasks in the List view: one change each (the server checks every one). */
  async function bulk(list: Task[], change: BulkChange) {
    let failed = 0;
    let firstProblem = "";
    for (const task of list) {
      try {
        if (change === "delete") {
          await tasksApi.remove(task.id);
          setTasks((old) => (old ?? []).filter((t) => t.id !== task.id));
        } else {
          const { task: next } = await tasksApi.update(task.id, change.projectId !== undefined ? { ...change, listId: null } : change);
          upsert(next);
        }
      } catch (reason) {
        failed++;
        firstProblem ||= say(reason, "");
      }
    }
    const done = list.length - failed;
    const said = failed
      ? `${done} of ${list.length} changed. ${failed} couldn't be${firstProblem ? `: ${firstProblem}` : "."}`
      : `${done} task${done > 1 ? "s" : ""} ${change === "delete" ? "deleted" : "changed"}.`;
    setNotice(said);
    // Only clear this note: a newer one (another bulk change, a failed drop) keeps its own time.
    window.setTimeout(() => setNotice((now) => (now === said ? "" : now)), failed ? 10_000 : 5000);
  }

  // N = new task, / = search (not while typing or with a dialog open).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(document.activeElement) || !tasks) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setCreating(true);
      } else if (e.key === "/" && searchRef.current) {
        e.preventDefault();
        searchRef.current.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tasks]);

  const inProject = useMemo(
    () =>
      (tasks ?? []).filter(
        (t) =>
          (projectId === "all" || (projectId === "none" ? !t.projectId : t.projectId === projectId)) &&
          (!listId || (listId === "none" ? !t.listId : t.listId === listId)),
      ),
    [tasks, projectId, listId],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^#/, "");
    const weekAgo = Date.now() - 7 * 86_400_000;
    const by: Record<CardSort, (a: Task, b: Task) => number> = {
      priority: (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
      due: (a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999") || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority],
      newest: (a, b) => b.number - a.number,
      updated: (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
    };
    return inProject
      .filter((t) =>
        // My work hides the Who filter, so it doesn't apply there.
        who === "all" || view === "mine"
          ? true
          : who === "mine"
            ? t.assigneeIds.includes(meId)
            : who === "none"
              ? !t.assigneeIds.length
              : who === "reported"
                ? t.createdBy === meId
                : t.assigneeIds.includes(who),
      )
      .filter((t) => priority === "all" || t.priority === priority)
      .filter((t) => kind === "all" || t.kind === kind)
      .filter((t) => (view === "done" ? t.status === "done" : !hideOldDone || t.status !== "done" || Date.parse(t.doneAt ?? t.updatedAt) > weekAgo))
      .filter((t) => !q || String(t.number) === q || `${t.title} ${t.details} ${t.area}`.toLowerCase().includes(q))
      .sort(by[cardSort]);
  }, [inProject, query, who, priority, kind, hideOldDone, meId, view, cardSort]);
  const counts = useMemo(() => {
    const openList = (tasks ?? []).filter((t) => t.status !== "done");
    return {
      open: openList.length,
      urgent: openList.filter((t) => t.priority === "urgent").length,
      mine: openList.filter((t) => t.assigneeIds.includes(meId)).length,
      late: openList.filter((t) => t.assigneeIds.includes(meId) && dueState(t) === "late").length,
      fresh: (tasks ?? []).filter((t) => t.unseen).length,
    };
  }, [tasks, meId]);
  const openIn = (pid: string | null) => (tasks ?? []).filter((t) => t.status !== "done" && t.projectId === pid).length;
  const openInList = (pid: string, lid: string | null) =>
    (tasks ?? []).filter((t) => t.status !== "done" && t.projectId === pid && (lid ? t.listId === lid : !t.listId)).length;
  const currentProject = projects.find((p) => p.id === projectId);
  const currentList = currentProject?.lists.find((l) => l.id === listId);
  // An old link (or another person's delete) can point at a group or list that's gone: show All tasks / the group.
  const staleGroup = !!tasks && projectId !== "all" && projectId !== "none" && !currentProject;
  const staleList = !!tasks && !!listId && listId !== "none" && !!currentProject && !currentList;
  useEffect(() => {
    if (staleGroup) setParam("project", null, false, { list: null });
    else if (staleList) setParam("list", null);
  }, [staleGroup, staleList]); // eslint-disable-line react-hooks/exhaustive-deps
  const shared = { people, projects, onOpen: (id: string) => open(id), onMove: (t: Task, s: TaskStatus) => void move(t, s) };

  return (
    <div className="tk-page">
      <header className="tk-head">
        <div className="tk-head-text">
          <h1>Team tasks</h1>
          <p className="tk-muted">
            {tasks ? (
              <>
                {counts.open} open · {counts.mine} for you
                {counts.urgent > 0 && <> · {counts.urgent} urgent</>}
                {counts.late > 0 && <strong className="tk-late"> · {counts.late} overdue</strong>}
                {counts.fresh > 0 && <> · {counts.fresh} with new activity</>}
              </>
            ) : (
              "Report what you found, give it to someone, and follow it to Done."
            )}
          </p>
        </div>
        <div className="tk-head-actions">
          <button type="button" className="btn btn-quiet" onClick={() => setMembersOpen(true)} disabled={!tasks}>
            People ({people.length})
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)} disabled={!tasks} aria-keyshortcuts="n">
            <PlusIcon /> New task
          </button>
        </div>
      </header>

      <div className="tk-layout">
        <nav className="tk-rail" aria-label="Groups">
          <p className="tk-rail-title">Groups</p>
          <ul>
            <li>
              <button
                type="button"
                className={`tk-rail-item${projectId === "all" ? " is-on" : ""}`}
                aria-current={projectId === "all" ? "true" : undefined}
                onClick={() => pickGroup(null)}
              >
                <span className="tk-rail-name">All tasks</span>
                <span className="tk-count">{counts.open}</span>
              </button>
            </li>
            {projects.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className={`tk-rail-item${projectId === p.id && !listId ? " is-on" : ""}`}
                  aria-current={projectId === p.id && !listId ? "true" : undefined}
                  aria-expanded={p.lists.length ? projectId === p.id : undefined}
                  onClick={() => pickGroup(p.id)}
                >
                  <span className={`tk-dot is-${p.color}`} aria-hidden="true" />
                  <span className="tk-rail-name">{p.name}</span>
                  <span className="tk-count">{openIn(p.id)}</span>
                </button>
                {projectId === p.id && p.lists.length > 0 && (
                  <ul className="tk-rail-lists" aria-label={`Lists in ${p.name}`}>
                    {[...p.lists.map((l) => ({ id: l.id, name: l.name })), { id: "none", name: "Not in a list" }].map((l) => (
                      <li key={l.id}>
                        <button
                          type="button"
                          className={`tk-rail-item is-list${listId === l.id ? " is-on" : ""}`}
                          aria-current={listId === l.id ? "true" : undefined}
                          onClick={() => pickGroup(p.id, l.id)}
                        >
                          <span className="tk-rail-name">{l.name}</span>
                          <span className="tk-count">{openInList(p.id, l.id === "none" ? null : l.id)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
            {(tasks ?? []).some((t) => !t.projectId) && (
              <li>
                <button
                  type="button"
                  className={`tk-rail-item${projectId === "none" ? " is-on" : ""}`}
                  aria-current={projectId === "none" ? "true" : undefined}
                  onClick={() => pickGroup("none")}
                >
                  <span className="tk-dot is-slate" aria-hidden="true" />
                  <span className="tk-rail-name">No group</span>
                  <span className="tk-count">{openIn(null)}</span>
                </button>
              </li>
            )}
          </ul>
          <div className="tk-rail-actions">
            <button type="button" className="tk-link" onClick={() => setProjectEdit("new")} disabled={!tasks}>
              + New group
            </button>
            {projects.length > 1 && (
              <button type="button" className="tk-link" onClick={() => setArranging(true)}>
                Arrange
              </button>
            )}
          </div>
        </nav>

        {/* Phones: the groups rail becomes two pickers. */}
        <div className="tk-rail-picks">
          <select aria-label="Show group" value={projectId} onChange={(e) => pickGroup(e.target.value === "all" ? null : e.target.value)}>
            <option value="all">All tasks ({counts.open})</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({openIn(p.id)})
              </option>
            ))}
            {(projectId === "none" || (tasks ?? []).some((t) => !t.projectId)) && <option value="none">No group ({openIn(null)})</option>}
          </select>
          {currentProject && currentProject.lists.length > 0 && (
            <select aria-label="Show list" value={listId ?? ""} onChange={(e) => pickGroup(currentProject.id, e.target.value || null)}>
              <option value="">All lists</option>
              {currentProject.lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
              <option value="none">Not in a list</option>
            </select>
          )}
          <button type="button" className="tk-link" onClick={() => setProjectEdit("new")} disabled={!tasks}>
            + New group
          </button>
        </div>

        <div className="tk-main">
          {currentProject && (
            <div className="tk-project-head">
              <h2>
                <span className={`tk-dot is-${currentProject.color}`} aria-hidden="true" /> {currentProject.name}
                {currentList && <span className="tk-muted"> · {currentList.name}</span>}
                {listId === "none" && <span className="tk-muted"> · Not in a list</span>}
              </h2>
              {(currentProject.description || currentProject.onlyKind) && (
                <p className="tk-muted">
                  {currentProject.description}
                  {currentProject.description && currentProject.onlyKind && " "}
                  {currentProject.onlyKind && `Takes only ${KIND_PLURAL[currentProject.onlyKind]}.`}
                </p>
              )}
              <button type="button" className="tk-link" onClick={() => setProjectEdit(currentProject)}>
                Edit group and lists
              </button>
            </div>
          )}

          <div className="tk-views" role="tablist" aria-label="View">
            {VIEWS.map((v) => (
              <button
                key={v.key}
                type="button"
                role="tab"
                aria-selected={view === v.key}
                className={view === v.key ? "is-on" : ""}
                onClick={() => setParam("view", v.key === "board" ? null : v.key)}
              >
                {v.label}
                {v.key === "mine" && counts.mine > 0 && <span className="tk-count">{counts.mine}</span>}
              </button>
            ))}
          </div>

          {view !== "mentions" && (
            <div className="tk-filters" role="search">
              <label className="tk-search">
                <SearchIcon />
                <span className="sr-only">Search tasks</span>
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search or #number"
                  aria-keyshortcuts="/"
                />
              </label>
              {view !== "mine" && (
                <select value={who} onChange={(e) => setWho(e.target.value)} aria-label="Who">
                  <option value="all">Everyone</option>
                  <option value="mine">For me</option>
                  <option value="reported">Reported by me</option>
                  <option value="none">Nobody yet</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}
              <select value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority">
                <option value="all">Any priority</option>
                {PRIORITIES.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </select>
              <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type">
                <option value="all">Any type</option>
                {KINDS.map((k) => (
                  <option key={k.key} value={k.key}>
                    {k.label}
                  </option>
                ))}
              </select>
              {(view === "board" || view === "mine") && (
                <select value={cardSort} onChange={(e) => setCardSort(e.target.value as CardSort)} aria-label="Sort cards">
                  {CARD_SORTS.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              )}
              {view === "list" && (
                <label className="tk-check">
                  <input type="checkbox" checked={hideOldDone} onChange={(e) => setHideOldDone(e.target.checked)} />
                  Hide Done older than a week
                </label>
              )}
              {(query || who !== "all" || priority !== "all" || kind !== "all") && (
                <button
                  type="button"
                  className="tk-link"
                  onClick={() => {
                    setQuery("");
                    setWho("all");
                    setPriority("all");
                    setKind("all");
                  }}
                >
                  Clear
                </button>
              )}
            </div>
          )}

          {notice && (
            <p className="tk-notice" role="status">
              {notice}
            </p>
          )}
          {error && (
            <p className="tk-error" role="alert">
              {error}{" "}
              <button type="button" className="btn btn-quiet" onClick={() => load()}>
                Try again
              </button>
            </p>
          )}

          {!tasks && !error ? (
            <p className="tk-muted" role="status">
              Loading tasks…
            </p>
          ) : tasks ? (
            view === "board" ? (
              <BoardView tasks={shown} allEmpty={tasks.length === 0} {...shared} />
            ) : view === "list" ? (
              <ListView tasks={shown} onBulk={bulk} {...shared} />
            ) : view === "done" ? (
              <ListView key="done" tasks={shown} onBulk={bulk} done {...shared} />
            ) : view === "mine" ? (
              <MineView tasks={shown} meId={meId} {...shared} />
            ) : (
              <MentionsView people={people} onOpen={(id) => open(id)} />
            )
          ) : null}
        </div>
      </div>

      {creating && (
        <NewTaskDialog
          people={people}
          projects={projects}
          meId={meId}
          defaults={currentProject ? { projectId: currentProject.id, listId: currentList?.id ?? null } : undefined}
          onClose={() => setCreating(false)}
          onCreated={(task, problem) => {
            upsert(task);
            setCreating(false);
            if (problem) {
              setNotice(problem);
              window.setTimeout(() => setNotice((now) => (now === problem ? "" : now)), 10_000);
            }
          }}
        />
      )}
      {openId && tasks && (
        <TaskDialog
          key={openId}
          taskId={openId}
          people={people}
          projects={projects}
          meId={meId}
          isSuper={isSuper}
          onClose={() => open(null)}
          onChanged={upsert}
          onDeleted={(id) => {
            setTasks((old) => (old ?? []).filter((t) => t.id !== id));
            open(null);
          }}
          onDuplicated={(task) => {
            upsert(task);
            setParam("task", task.id, false);
          }}
        />
      )}
      {membersOpen && (
        <MembersDialog people={people} canManage={canManage} meId={meId} onClose={() => setMembersOpen(false)} onChanged={setPeople} />
      )}
      {projectEdit && (
        <ProjectDialog
          project={projectEdit === "new" ? null : projectEdit}
          canDelete={projectEdit !== "new" && (projectEdit.createdBy === meId || canManage)}
          canManage={canManage}
          meId={meId}
          onClose={() => setProjectEdit(null)}
          onSaved={(p, close) => {
            setProjects((old) => (old.some((x) => x.id === p.id) ? old.map((x) => (x.id === p.id ? p : x)) : [...old, p]));
            // Tasks of a deleted list, or a group that now takes one type: the server changed them.
            load(true);
            if (close) setProjectEdit(null);
          }}
          onDeleted={(id) => {
            setProjects((old) => old.filter((x) => x.id !== id));
            setTasks((old) => (old ?? []).map((t) => (t.projectId === id ? { ...t, projectId: null, listId: null } : t)));
            if (projectId === id) pickGroup(null);
            setProjectEdit(null);
          }}
        />
      )}
      {arranging && (
        <ArrangeGroups
          projects={projects}
          onClose={() => setArranging(false)}
          onSaved={(next) => {
            setProjects(next);
            setArranging(false);
          }}
        />
      )}
    </div>
  );
}
