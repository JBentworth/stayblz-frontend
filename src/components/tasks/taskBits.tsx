import { useId, useMemo, useState, type ReactNode } from "react";
import { addZoneDays, fmtDay, zoneDateInput } from "../../appTime";
import type { Project, Task, TaskList, TaskPerson } from "./tasksApi";

/** Small parts shared by the Team tasks views and dialogs. */

export const personName = (people: TaskPerson[], id: string | null) =>
  people.find((p) => p.id === id)?.name ?? (id ? "Former member" : "Nobody");
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";
/** A steady colour per person, so the same face always looks the same. */
const hue = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);

export function Face({ person, size = 26 }: { person: { id: string; name: string }; size?: number }) {
  return (
    <span
      className="tk-face"
      style={{ width: size, height: size, fontSize: size * 0.4, ["--tk-hue" as string]: String(hue(person.id)) }}
      title={person.name}
      aria-hidden="true"
    >
      {initials(person.name)}
    </span>
  );
}

/** Overlapping faces for a task's people, with their names for screen readers. */
export function Faces({ ids, people, max = 3 }: { ids: string[]; people: TaskPerson[]; max?: number }) {
  if (!ids.length) return <span className="tk-muted tk-nobody">Nobody yet</span>;
  const names = ids.map((id) => personName(people, id));
  return (
    <span className="tk-faces" aria-label={`For ${names.join(", ")}`}>
      {ids.slice(0, max).map((id) => (
        <Face key={id} person={{ id, name: personName(people, id) }} />
      ))}
      {ids.length > max && <span className="tk-face tk-face-more" aria-hidden="true">+{ids.length - max}</span>}
    </span>
  );
}

/** Today in Utah (the whole site runs on Utah time). */
export const todayUtah = () => zoneDateInput();
export type DueState = "late" | "today" | "soon" | "later" | "none";
export function dueState(task: Pick<Task, "dueOn" | "status">): DueState {
  if (!task.dueOn || task.status === "done") return "none";
  const today = todayUtah();
  if (task.dueOn < today) return "late";
  if (task.dueOn === today) return "today";
  return task.dueOn <= zoneDateInput(addZoneDays(Date.now(), 3)) ? "soon" : "later";
}
export const dayText = (day: string | null) => (day ? fmtDay(day, { month: "short", day: "numeric" }) : "");

export function DueChip({ task }: { task: Pick<Task, "dueOn" | "status"> }) {
  const state = dueState(task);
  if (!task.dueOn) return null;
  const word = state === "late" ? "Overdue" : state === "today" ? "Due today" : `Due ${dayText(task.dueOn)}`;
  return (
    <span className={`tk-due is-${state}`} title={`Due ${fmtDay(task.dueOn)}`}>
      {state === "late" ? `${word} · ${dayText(task.dueOn)}` : word}
    </span>
  );
}

export function ProjectTag({ project, list }: { project: Project | undefined; list?: TaskList }) {
  if (!project) return null;
  return (
    <span className={`tk-project is-${project.color}`}>
      <span className="tk-dot" aria-hidden="true" />
      {project.name}
      {list && <span className="tk-project-list"> · {list.name}</span>}
    </span>
  );
}

/** Pick several people: chips for who's in, a search box to add more. */
export function PeoplePicker({
  label,
  people,
  value,
  onChange,
  max = 8,
}: {
  label: string;
  people: TaskPerson[];
  value: string[];
  onChange: (ids: string[]) => void;
  max?: number;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people.filter((p) => !value.includes(p.id) && (!q || p.name.toLowerCase().includes(q))).slice(0, 8);
  }, [people, value, query]);
  return (
    <div className="tk-field tk-people">
      <label htmlFor={id}>{label}</label>
      {value.length > 0 && (
        <ul className="tk-chips" aria-label={`${label}: chosen`}>
          {value.map((pid) => (
            <li key={pid}>
              <Face person={{ id: pid, name: personName(people, pid) }} size={22} />
              {personName(people, pid)}
              <button type="button" aria-label={`Remove ${personName(people, pid)}`} onClick={() => onChange(value.filter((v) => v !== pid))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {value.length < max && (
        <>
          <input
            id={id}
            list={`${id}-list`}
            value={query}
            placeholder={value.length ? "Add someone else…" : "Type a name…"}
            autoComplete="off"
            onChange={(e) => {
              const typed = e.target.value;
              // Picking from the list fills the box with the exact name: add that person. While typing, an exact name
              // only counts when no longer name starts with it ("Ann" waits while "Anna" is still possible).
              const picked = (e.nativeEvent as InputEvent).inputType;
              const fromList = !picked || picked === "insertReplacementText";
              const lower = typed.toLowerCase();
              const hit = people.find((p) => p.name === typed && !value.includes(p.id));
              const longer = people.some((p) => p.name !== typed && !value.includes(p.id) && p.name.toLowerCase().startsWith(lower));
              if (hit && (fromList || !longer)) {
                onChange([...value, hit.id]);
                setQuery("");
              } else setQuery(typed);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && options.length) {
                e.preventDefault();
                const q = query.trim().toLowerCase();
                onChange([...value, (options.find((p) => p.name.toLowerCase() === q) ?? options[0]).id]);
                setQuery("");
              }
            }}
          />
          <datalist id={`${id}-list`}>
            {options.map((p) => (
              <option key={p.id} value={p.name} />
            ))}
          </datalist>
        </>
      )}
    </div>
  );
}

/** Comment text with "@Full Name" of board people highlighted. Plain text only (never HTML). */
export function MentionText({ text, people }: { text: string; people: TaskPerson[] }) {
  const names = people.map((p) => p.name).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!names.length || !text.includes("@")) return <>{text}</>;
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`@(${names.map(escape).join("|")})`, "g");
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    out.push(
      <mark key={m.index} className="tk-mention">
        {m[0]}
      </mark>,
    );
    last = m.index! + m[0].length;
  }
  out.push(text.slice(last));
  return <>{out}</>;
}

export const sizeText = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
