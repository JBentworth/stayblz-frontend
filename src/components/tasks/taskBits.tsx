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

export function Face({ person, size = 22 }: { person: { id: string; name: string }; size?: number }) {
  return (
    <span
      className="tk-face"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42), ["--tk-hue" as string]: String(hue(person.id)) }}
      title={person.name}
      aria-hidden="true"
    >
      {initials(person.name)}
    </span>
  );
}

/** Overlapping faces for a task's people, with their names for screen readers. `empty` = what shows for nobody. */
export function Faces({ ids, people, max = 3, empty = null }: { ids: string[]; people: TaskPerson[]; max?: number; empty?: ReactNode }) {
  if (!ids.length) return <>{empty}</>;
  const names = ids.map((id) => personName(people, id));
  return (
    <span className="tk-faces" aria-label={`For ${names.join(", ")}`} title={names.join(", ")}>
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

/** The due date as plain words: "Dec 11", "Due today", "Late · Dec 8". */
export function DueChip({ task }: { task: Pick<Task, "dueOn" | "status"> }) {
  const state = dueState(task);
  if (!task.dueOn) return null;
  const word = state === "late" ? `Late · ${dayText(task.dueOn)}` : state === "today" ? "Due today" : `Due ${dayText(task.dueOn)}`;
  return (
    <span className={`tk-due is-${state}`} title={`Due ${fmtDay(task.dueOn)}`}>
      <CalendarIcon />
      {word}
    </span>
  );
}

export function ProjectTag({ project, list }: { project: Project | undefined; list?: TaskList }) {
  if (!project) return null;
  return (
    <span className={`tk-project is-${project.color}`}>
      <span className="tk-dot" aria-hidden="true" />
      {project.name}
      {list && <span className="tk-project-list"> › {list.name}</span>}
    </span>
  );
}

/** The files just picked, with the box emptied so picking the same file again (after removing it) still counts. */
export function takeFiles(input: HTMLInputElement): File[] {
  const picked = Array.from(input.files ?? []);
  input.value = "";
  return picked;
}

/** A small ring that fills up as a task moves along: Later (dashed) → To do → Doing → To push → QA check → Done. */
export function StepGlyph({ status }: { status: Task["status"] }) {
  return <span className={`tk-glyph is-${status}`} aria-hidden="true" />;
}

/* Line icons (16 px, currentColor). */
const icon = (path: ReactNode, size = 14) => (
  <svg className="tk-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {path}
  </svg>
);
export const CalendarIcon = () => icon(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>);
export const CommentIcon = () => icon(<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z" />);
export const ClipIcon = () => icon(<path d="M21 11.5l-8.6 8.6a5 5 0 0 1-7.1-7.1l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9" />);
export const CheckIcon = () => icon(<><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M8 12l3 3 5-6" /></>);
export const PlusIcon = () => icon(<path d="M12 5v14M5 12h14" />, 16);
export const SearchIcon = () => icon(<><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>, 16);
export const MoveIcon = () => icon(<path d="M7 7h10v10M7 17L17 7" />);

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
