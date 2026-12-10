import { useState, type FormEvent } from "react";
import Modal from "../Modal";
import DialogHead from "../ui/DialogHead";
import { useConfirm } from "../ui/Confirm";
import { COLORS, KINDS, KIND_PLURAL, tasksApi, type Project, type ProjectColor, type TaskKind, type TaskList, type TaskPerson } from "./tasksApi";
import { Face } from "./taskBits";
import { say } from "./TaskDialog";

/** Who is on the board. Admins add people by email (they need a Stayblz account) and remove members. */
export function MembersDialog({
  people,
  canManage,
  meId,
  onClose,
  onChanged,
}: {
  people: TaskPerson[];
  canManage: boolean;
  meId: string;
  onClose: () => void;
  onChanged: (people: TaskPerson[]) => void;
}) {
  const confirm = useConfirm();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  async function add(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      const { people: next } = await tasksApi.addMember(email.trim());
      onChanged(next);
      setNote(`${email.trim()} is on the board now. They'll see Team tasks in their menu.`);
      setEmail("");
    } catch (reason) {
      setError(say(reason, "That person couldn't be added. Try again."));
    } finally {
      setBusy(false);
    }
  }
  async function remove(person: TaskPerson) {
    if (!(await confirm({ title: `Remove ${person.name} from Team tasks?`, message: "Their tasks and comments stay. They won't see the board any more.", confirmLabel: "Remove", tone: "danger" })))
      return;
    setError("");
    try {
      const { people: next } = await tasksApi.removeMember(person.id);
      onChanged(next);
    } catch (reason) {
      setError(say(reason, "That person couldn't be removed. Try again."));
    }
  }
  const admins = people.filter((p) => p.role === "admin");
  const members = people.filter((p) => p.role === "member");
  return (
    <Modal label="People on the board" onClose={onClose} className="tk-dialog gx-layer">
      <DialogHead kicker="Team tasks" title="People on the board" onClose={onClose} />
      <div className="dlg">
        <p className="tk-muted">Admins are always on the board. Others (QA, bosses) are added here and see only Team tasks, no other admin tools.</p>
        {canManage && (
          <form className="tk-member-add" onSubmit={add}>
            <label className="tk-field">
              <span>Add someone by email</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" autoComplete="off" />
            </label>
            <button type="submit" className="btn btn-primary" disabled={busy || !email.trim()}>
              {busy ? "Adding…" : "Add"}
            </button>
          </form>
        )}
        {note && (
          <p className="tk-saved" role="status">
            {note}
          </p>
        )}
        {error && (
          <p className="tk-error" role="alert">
            {error}
          </p>
        )}
        <h3 className="tk-sub">Members ({members.length})</h3>
        {members.length ? (
          <ul className="tk-people-list">
            {members.map((p) => (
              <li key={p.id}>
                <Face person={p} />
                <span>{p.name}</span>
                {canManage && p.id !== meId && (
                  <button type="button" className="tk-link" onClick={() => remove(p)}>
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="tk-muted">Nobody yet besides the admins.</p>
        )}
        <h3 className="tk-sub">Admins ({admins.length})</h3>
        <ul className="tk-people-list">
          {admins.map((p) => (
            <li key={p.id}>
              <Face person={p} />
              <span>{p.name}</span>
            </li>
          ))}
        </ul>
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}

const COLOR_WORD: Record<ProjectColor, string> = {
  emerald: "Green",
  blue: "Blue",
  violet: "Violet",
  amber: "Amber",
  rose: "Rose",
  teal: "Teal",
  slate: "Grey",
};

/** Make or edit a group: name, colour, which type it takes, and its lists. Its maker or an admin can delete it. */
export function ProjectDialog({
  project,
  canDelete,
  canManage,
  meId,
  onClose,
  onSaved,
  onDeleted,
}: {
  project: Project | null;
  canDelete: boolean;
  canManage: boolean;
  meId: string;
  onClose: () => void;
  /** Saved, or its lists changed (the dialog stays open for lists). */
  onSaved: (project: Project, close: boolean) => void;
  onDeleted: (id: string) => void;
}) {
  const confirm = useConfirm();
  const [name, setName] = useState(project?.name ?? "");
  const [description, setDescription] = useState(project?.description ?? "");
  const [color, setColor] = useState<ProjectColor>(project?.color ?? "emerald");
  const [onlyKind, setOnlyKind] = useState<TaskKind | "">(project?.onlyKind ?? "");
  const [lists, setLists] = useState<TaskList[]>(project?.lists ?? []);
  const [newList, setNewList] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const keepLists = (next: TaskList[]) => {
    setLists(next);
    if (project) onSaved({ ...project, lists: next }, false);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Give the group a name.");
    if (
      project &&
      onlyKind &&
      onlyKind !== project.onlyKind &&
      !(await confirm({
        title: `Only ${KIND_PLURAL[onlyKind]} in “${project.name}”?`,
        message: `Tasks already in this group become ${KIND_PLURAL[onlyKind]}. Their history shows the change.`,
        confirmLabel: "Save",
      }))
    )
      return;
    setBusy(true);
    setError("");
    try {
      const input = { name: name.trim(), description: description.trim(), color, onlyKind: onlyKind || null };
      const { project: saved } = project ? await tasksApi.editProject(project.id, input) : await tasksApi.addProject(input);
      onSaved({ ...saved, lists: project ? lists : saved.lists }, true);
    } catch (reason) {
      setError(say(reason, "The group couldn't be saved. Try again."));
      setBusy(false);
    }
  }
  async function remove() {
    if (!project) return;
    if (
      !(await confirm({
        title: `Delete “${project.name}”?`,
        message: "Its lists are deleted. Its tasks stay on the board, with no group.",
        confirmLabel: "Delete group",
        tone: "danger",
      }))
    )
      return;
    try {
      await tasksApi.removeProject(project.id);
      onDeleted(project.id);
    } catch (reason) {
      setError(say(reason, "The group couldn't be deleted. Try again."));
    }
  }
  async function addList(e: FormEvent) {
    e.preventDefault();
    if (!project || !newList.trim()) return;
    setError("");
    try {
      const { list } = await tasksApi.addList(project.id, newList.trim());
      keepLists([...lists, list]);
      setNewList("");
    } catch (reason) {
      setError(say(reason, "The list couldn't be added. Try again."));
    }
  }
  async function renameList(list: TaskList, next: string) {
    if (!next.trim() || next.trim() === list.name) return;
    setError("");
    try {
      const { list: saved } = await tasksApi.renameList(list.id, next.trim());
      keepLists(lists.map((l) => (l.id === saved.id ? saved : l)));
    } catch (reason) {
      setError(say(reason, "The list couldn't be renamed. Try again."));
    }
  }
  async function moveList(index: number, by: -1 | 1) {
    if (!project) return;
    const next = [...lists];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    const before = lists;
    keepLists(next);
    try {
      await tasksApi.orderLists(project.id, next.map((l) => l.id));
    } catch (reason) {
      keepLists(before);
      setError(say(reason, "The lists couldn't be moved. Try again."));
    }
  }
  async function removeList(list: TaskList) {
    if (
      !(await confirm({
        title: `Delete the list “${list.name}”?`,
        message: "Its tasks stay in this group, with no list.",
        confirmLabel: "Delete list",
        tone: "danger",
      }))
    )
      return;
    try {
      await tasksApi.removeList(list.id);
      keepLists(lists.filter((l) => l.id !== list.id));
    } catch (reason) {
      setError(say(reason, "The list couldn't be deleted. Try again."));
    }
  }

  return (
    <Modal label={project ? "Edit group" : "New group"} onClose={onClose} className="tk-dialog gx-layer">
      <DialogHead kicker="Team tasks" title={project ? "Edit group" : "New group"} onClose={onClose} />
      <div className="dlg tk-group-dlg">
        <form id="tk-group-form" className="tk-group-form" onSubmit={submit}>
          <label className="tk-field">
            <span>Name</span>
            <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Stayblz bugs, Paddock, Billing" autoFocus />
          </label>
          <label className="tk-field">
            <span>
              About <small>Optional</small>
            </span>
            <input maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What this group is for" />
          </label>
          <label className="tk-field">
            <span>Takes</span>
            <select value={onlyKind} onChange={(e) => setOnlyKind(e.target.value as TaskKind | "")}>
              <option value="">Any type of task</option>
              {KINDS.map((k) => (
                <option key={k.key} value={k.key}>
                  Only {KIND_PLURAL[k.key]}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="tk-colors">
            <legend>Colour</legend>
            {COLORS.map((c) => (
              <label key={c} className={`tk-color is-${c}${color === c ? " is-on" : ""}`}>
                <input type="radio" name="tk-color" value={c} checked={color === c} onChange={() => setColor(c)} />
                <span className="tk-dot" aria-hidden="true" />
                {COLOR_WORD[c]}
              </label>
            ))}
          </fieldset>
        </form>
        {project ? (
          <section className="tk-lists-edit" aria-labelledby="tk-lists-title">
            <h3 id="tk-lists-title">Lists in this group</h3>
            <p className="tk-muted">Split the group up, e.g. Log in, Chat, Paddock. Lists save as you change them.</p>
            {lists.length > 0 && (
              <ul className="tk-list-rows">
                {lists.map((l, i) => (
                  <li key={l.id}>
                    <input
                      aria-label={`Name of the list ${l.name}`}
                      defaultValue={l.name}
                      maxLength={60}
                      onBlur={(e) => void renameList(l, e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
                    />
                    <button type="button" className="btn btn-quiet" aria-label={`Move ${l.name} up`} disabled={i === 0} onClick={() => void moveList(i, -1)}>
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn btn-quiet"
                      aria-label={`Move ${l.name} down`}
                      disabled={i === lists.length - 1}
                      onClick={() => void moveList(i, 1)}
                    >
                      ↓
                    </button>
                    {(l.createdBy === meId || canManage) && (
                      <button type="button" className="btn btn-quiet" aria-label={`Delete the list ${l.name}`} onClick={() => void removeList(l)}>
                        ×
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <form className="tk-inline-add" onSubmit={addList}>
              <label className="sr-only" htmlFor="tk-new-list">
                New list name
              </label>
              <input id="tk-new-list" maxLength={60} value={newList} onChange={(e) => setNewList(e.target.value)} placeholder="New list name" />
              <button type="submit" className="btn btn-quiet" disabled={!newList.trim()}>
                Add list
              </button>
            </form>
          </section>
        ) : (
          <p className="tk-muted">After you make the group you can add lists inside it.</p>
        )}
        {error && (
          <p className="tk-error" role="alert">
            {error}
          </p>
        )}
        <div className="dlg-actions">
          {project && canDelete && (
            <button type="button" className="btn btn-danger" onClick={remove}>
              Delete group
            </button>
          )}
          <button type="button" className="btn btn-quiet" onClick={onClose}>
            {project ? "Close" : "Cancel"}
          </button>
          <button type="submit" form="tk-group-form" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : project ? "Save" : "Create group"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Put the groups in the team's order (the same for everyone). */
export function ArrangeGroups({ projects, onClose, onSaved }: { projects: Project[]; onClose: () => void; onSaved: (projects: Project[]) => void }) {
  const [order, setOrder] = useState(projects);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const move = (index: number, by: -1 | 1) =>
    setOrder((old) => {
      const next = [...old];
      const [item] = next.splice(index, 1);
      next.splice(index + by, 0, item);
      return next;
    });
  async function save() {
    setBusy(true);
    setError("");
    try {
      const { projects: saved } = await tasksApi.orderProjects(order.map((p) => p.id));
      onSaved(saved);
    } catch (reason) {
      setError(say(reason, "The order couldn't be saved. Try again."));
      setBusy(false);
    }
  }
  return (
    <Modal label="Arrange groups" onClose={onClose} className="tk-dialog gx-layer">
      <DialogHead kicker="Team tasks" title="Arrange groups" onClose={onClose} />
      <div className="dlg">
        <p className="tk-muted">This order is the same for everyone on the board.</p>
        <ol className="tk-list-rows">
          {order.map((p, i) => (
            <li key={p.id}>
              <span className={`tk-dot is-${p.color}`} aria-hidden="true" />
              <span className="tk-rail-name">{p.name}</span>
              <button type="button" className="btn btn-quiet" aria-label={`Move ${p.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                ↑
              </button>
              <button type="button" className="btn btn-quiet" aria-label={`Move ${p.name} down`} disabled={i === order.length - 1} onClick={() => move(i, 1)}>
                ↓
              </button>
            </li>
          ))}
        </ol>
        {error && (
          <p className="tk-error" role="alert">
            {error}
          </p>
        )}
        <div className="dlg-actions">
          <button type="button" className="btn btn-quiet" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
            {busy ? "Saving…" : "Save order"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
