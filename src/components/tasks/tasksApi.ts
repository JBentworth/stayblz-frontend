import { api, apiUpload, API_BASE } from "../../api";

/** Team tasks (admins + QA): the board's data. Server: stayblz-backend routes/teamTasks.ts. */
export type TaskStatus = "todo" | "doing" | "to_push" | "done";
export type TaskPriority = "urgent" | "high" | "normal" | "low";
export type TaskKind = "bug" | "feature" | "design" | "question" | "chore";

export interface Task {
  id: string;
  number: number;
  title: string;
  details: string;
  status: TaskStatus;
  priority: TaskPriority;
  kind: TaskKind;
  area: string;
  assigneeId: string | null;
  createdBy: string | null;
  dueOn: string | null;
  createdAt: string;
  updatedAt: string;
  doneAt: string | null;
  comments?: number;
  files?: number;
}
export interface TaskPerson {
  id: string;
  name: string;
}
export interface TaskComment {
  id: string;
  authorId: string | null;
  body: string;
  createdAt: string;
}
export interface TaskFile {
  id: string;
  uploadedBy: string | null;
  name: string;
  type: string;
  size: number;
  createdAt: string;
}

export const STATUSES: { key: TaskStatus; label: string }[] = [
  { key: "todo", label: "To do" },
  { key: "doing", label: "Doing" },
  { key: "to_push", label: "To push" },
  { key: "done", label: "Done" },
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
export const PRIORITY_RANK: Record<TaskPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
export const MAX_IMAGE = 10 * 1024 * 1024;

export type TaskInput = Partial<Pick<Task, "title" | "details" | "status" | "priority" | "kind" | "area" | "assigneeId" | "dueOn">>;

export const tasksApi = {
  list: () => api.get<{ tasks: Task[]; people: TaskPerson[] }>("/api/team-tasks"),
  get: (id: string) => api.get<{ task: Task; comments: TaskComment[]; files: TaskFile[] }>(`/api/team-tasks/${id}`),
  create: (input: TaskInput) => api.post<{ task: Task }>("/api/team-tasks", input),
  update: (id: string, input: TaskInput) => api.patch<{ task: Task }>(`/api/team-tasks/${id}`, input),
  remove: (id: string) => api.delete<{ ok: true }>(`/api/team-tasks/${id}`),
  comment: (id: string, body: string) => api.post<{ comment: TaskComment }>(`/api/team-tasks/${id}/comments`, { body }),
  addPicture: (id: string, file: File) =>
    apiUpload<{ file: TaskFile }>(`/api/team-tasks/${id}/files?name=${encodeURIComponent(file.name)}`, file, { "Content-Type": file.type }),
  pictureUrl: (fileId: string) => `${API_BASE}/api/team-tasks/files/${fileId}`,
};
