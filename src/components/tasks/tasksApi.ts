import { api, apiUpload, API_BASE } from "../../api";

/** Team tasks (admins + board members): the board's data. Server: stayblz-backend routes/teamTasks.ts + teamTaskBoard.ts. */
export type TaskStatus = "later" | "todo" | "doing" | "to_push" | "check" | "done";
export type TaskPriority = "urgent" | "high" | "normal" | "low";
export type TaskKind = "bug" | "feature" | "design" | "question" | "chore";
export type ProjectColor = "emerald" | "blue" | "violet" | "amber" | "rose" | "teal" | "slate";

export interface CheckItem {
  id: string;
  text: string;
  done: boolean;
}
export interface Task {
  id: string;
  number: number;
  title: string;
  details: string;
  status: TaskStatus;
  priority: TaskPriority;
  kind: TaskKind;
  area: string;
  projectId: string | null;
  /** A list inside the task's group. */
  listId: string | null;
  assigneeIds: string[];
  createdBy: string | null;
  startOn: string | null;
  dueOn: string | null;
  checklist: CheckItem[];
  checks: { done: number; total: number };
  createdAt: string;
  updatedAt: string;
  doneAt: string | null;
  comments?: number;
  files?: number;
  /** You're part of it and something happened since you last opened it. */
  unseen?: boolean;
}
export interface TaskPerson {
  id: string;
  name: string;
  role: "admin" | "member";
}
/** A list inside a group (e.g. "Stayblz bugs" → Log in, Chat). */
export interface TaskList {
  id: string;
  projectId: string;
  name: string;
  position: number;
  createdBy: string | null;
}
/** A group on the board ("Project" in the code and the API, "Group" on screen). */
export interface Project {
  id: string;
  name: string;
  description: string;
  color: ProjectColor;
  position: number;
  /** The one type this group takes ("Stayblz bugs" = bug), or null for any. */
  onlyKind: TaskKind | null;
  lists: TaskList[];
  createdBy: string | null;
  createdAt: string;
}
export interface TaskComment {
  id: string;
  authorId: string | null;
  body: string;
  mentions: string[];
  editedAt: string | null;
  createdAt: string;
}
export interface TaskFile {
  id: string;
  uploadedBy: string | null;
  commentId: string | null;
  name: string;
  type: string;
  size: number;
  createdAt: string;
}
export interface TaskEvent {
  id: string;
  actorId: string | null;
  kind: "created" | "status" | "people" | "priority" | "due" | "project" | "list" | "kind" | "title";
  from: string;
  to: string;
  createdAt: string;
}
export interface Mention extends TaskComment {
  task: { id: string; number: number; title: string; status: TaskStatus };
}

/** The steps, in order. "To push" = fixed, waiting for a release; "QA check" = live, QA confirms it. */
export const STATUSES: { key: TaskStatus; label: string; hint: string }[] = [
  { key: "later", label: "Later", hint: "Parked: ideas and things for another week." },
  { key: "todo", label: "To do", hint: "Ready to be picked up." },
  { key: "doing", label: "Doing", hint: "Someone is working on it." },
  { key: "to_push", label: "To push", hint: "Fixed or built, waiting for the next release." },
  { key: "check", label: "QA check", hint: "Live: QA confirms it works, then Done." },
  { key: "done", label: "Done", hint: "Finished and checked." },
];
export const PRIORITIES: { key: TaskPriority; label: string }[] = [
  { key: "urgent", label: "Urgent" },
  { key: "high", label: "High" },
  { key: "normal", label: "Normal" },
  { key: "low", label: "Low" },
];
export const KINDS: { key: TaskKind; label: string }[] = [
  { key: "bug", label: "Bug" },
  { key: "feature", label: "Feature" },
  { key: "design", label: "Design" },
  { key: "question", label: "Question" },
  { key: "chore", label: "Chore" },
];
export const COLORS: ProjectColor[] = ["emerald", "blue", "violet", "amber", "rose", "teal", "slate"];
export const PRIORITY_RANK: Record<TaskPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
export const STATUS_RANK: Record<TaskStatus, number> = { later: 0, todo: 1, doing: 2, to_push: 3, check: 4, done: 5 };
export const statusLabel = (key: string) => STATUSES.find((s) => s.key === key)?.label ?? key;
export const priorityLabel = (key: string) => PRIORITIES.find((p) => p.key === key)?.label ?? key;
export const kindLabel = (key: string) => KINDS.find((k) => k.key === key)?.label ?? key;
/** "bugs", "features"… for "This group only takes bugs." */
export const KIND_PLURAL: Record<TaskKind, string> = { bug: "bugs", feature: "features", design: "design tasks", question: "questions", chore: "chores" };

/** What a file can be, and how big (the server checks the same). */
export const FILE_RULES: Record<string, { max: number; what: "picture" | "video" | "pdf" }> = {
  "image/png": { max: 10, what: "picture" },
  "image/jpeg": { max: 10, what: "picture" },
  "image/webp": { max: 10, what: "picture" },
  "image/gif": { max: 10, what: "picture" },
  "video/mp4": { max: 50, what: "video" },
  "video/quicktime": { max: 50, what: "video" },
  "video/webm": { max: 50, what: "video" },
  "application/pdf": { max: 10, what: "pdf" },
};
export const FILE_ACCEPT = Object.keys(FILE_RULES).join(",");
/** What this server can keep right now (from the board: 4 MB each when it has no R2 storage). */
export type FileLimits = { pictureMB: number; videoMB: number; pdfMB: number };
let limits: FileLimits | null = null;
export const setFileLimits = (next: FileLimits | undefined) => {
  if (next) limits = next;
};
const maxMB = (what: "picture" | "video" | "pdf", fallback: number) =>
  limits ? (what === "picture" ? limits.pictureMB : what === "video" ? limits.videoMB : limits.pdfMB) : fallback;
/** A reason the file can't be added, or "" when it's fine. */
export function fileProblem(file: File): string {
  const rule = FILE_RULES[file.type];
  if (!rule) return `“${file.name}” can't be added. Use pictures, screen recordings (MP4, MOV, WebM) or PDFs.`;
  const max = maxMB(rule.what, rule.max);
  if (file.size > max * 1024 * 1024) return `“${file.name}” is over ${max} MB${rule.what === "video" ? " (screen recordings)" : ""}.`;
  return "";
}

/** A bug report's skeleton: QA's usual sections, so reports are complete and alike. */
export const BUG_TEMPLATE = `What happens:

What should happen:

Steps to see it:
1.

Device and browser:
`;

export type TaskInput = Partial<
  Pick<Task, "title" | "details" | "status" | "priority" | "kind" | "area" | "projectId" | "listId" | "assigneeIds" | "startOn" | "dueOn" | "checklist">
>;

export const tasksApi = {
  list: () =>
    api
      .get<{ tasks: Task[]; people: TaskPerson[]; projects: Project[]; canManage: boolean; fileLimits?: FileLimits }>("/api/team-tasks")
      // A server one release behind (during a deploy) has no lists, order or one-type groups yet: fill them in.
      .then((data) => ({
        ...data,
        tasks: (data.tasks ?? []).map((t) => ({ ...t, listId: t.listId ?? null })),
        people: data.people ?? [],
        projects: (data.projects ?? []).map((p) => ({ ...p, position: p.position ?? 0, onlyKind: p.onlyKind ?? null, lists: p.lists ?? [] })),
      })),
  get: (id: string) =>
    api.get<{ task: Task; comments: TaskComment[]; files: TaskFile[]; events: TaskEvent[] }>(`/api/team-tasks/${id}`),
  create: (input: TaskInput) => api.post<{ task: Task }>("/api/team-tasks", input),
  update: (id: string, input: TaskInput) => api.patch<{ task: Task }>(`/api/team-tasks/${id}`, input),
  remove: (id: string) => api.delete<{ ok: true }>(`/api/team-tasks/${id}`),
  duplicate: (id: string) => api.post<{ task: Task }>(`/api/team-tasks/${id}/duplicate`, {}),
  comment: (id: string, body: string, mentions: string[], withFiles = false) =>
    api.post<{ comment: TaskComment }>(`/api/team-tasks/${id}/comments`, { body, mentions, withFiles }),
  editComment: (commentId: string, body: string, mentions: string[]) =>
    api.patch<{ comment: TaskComment }>(`/api/team-tasks/comments/${commentId}`, { body, mentions }),
  removeComment: (commentId: string) => api.delete<{ ok: true }>(`/api/team-tasks/comments/${commentId}`),
  addFile: (id: string, file: File, commentId?: string, onProgress?: (fraction: number) => void) =>
    apiUpload<{ file: TaskFile }>(
      `/api/team-tasks/${id}/files?name=${encodeURIComponent(file.name)}${commentId ? `&comment=${commentId}` : ""}`,
      file,
      { "Content-Type": file.type },
      onProgress,
    ),
  removeFile: (fileId: string) => api.delete<{ ok: true }>(`/api/team-tasks/files/${fileId}`),
  fileUrl: (fileId: string) => `${API_BASE}/api/team-tasks/files/${fileId}`,
  mentions: () => api.get<{ mentions: Mention[] }>("/api/team-tasks/mentions"),
  addProject: (input: { name: string; color: ProjectColor; description?: string; onlyKind?: TaskKind | null }) =>
    api.post<{ project: Project }>("/api/team-tasks/projects", input),
  editProject: (id: string, input: Partial<{ name: string; color: ProjectColor; description: string; onlyKind: TaskKind | null }>) =>
    api.patch<{ project: Project }>(`/api/team-tasks/projects/${id}`, input),
  removeProject: (id: string) => api.delete<{ ok: true }>(`/api/team-tasks/projects/${id}`),
  orderProjects: (ids: string[]) => api.post<{ projects: Project[] }>("/api/team-tasks/projects/order", { ids }),
  addList: (projectId: string, name: string) => api.post<{ list: TaskList }>(`/api/team-tasks/projects/${projectId}/lists`, { name }),
  renameList: (id: string, name: string) => api.patch<{ list: TaskList }>(`/api/team-tasks/lists/${id}`, { name }),
  removeList: (id: string) => api.delete<{ ok: true }>(`/api/team-tasks/lists/${id}`),
  orderLists: (projectId: string, ids: string[]) =>
    api.post<{ projects: Project[] }>(`/api/team-tasks/projects/${projectId}/lists/order`, { ids }),
  addMember: (email: string) => api.post<{ people: TaskPerson[] }>("/api/team-tasks/members", { email }),
  removeMember: (accountId: string) => api.delete<{ people: TaskPerson[] }>(`/api/team-tasks/members/${accountId}`),
};
