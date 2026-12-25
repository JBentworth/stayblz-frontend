/** Recent Stayblz AI chats kept on this device. Image bytes stay out of storage. */

const THREADS_KEY = "stayblz.ai.orb-threads";
const THREAD_LIMIT = 12;

export type SavedOrbLine = {
  id: string;
  role: "user" | "assistant";
  text: string;
  messageId: string | null;
};

export type SavedOrbThread = {
  id: string;
  title: string;
  updatedAt: number;
  lines: SavedOrbLine[];
};

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function parseLine(value: unknown): SavedOrbLine | null {
  const row = record(value);
  if (!row) return null;
  const role = row.role === "user" || row.role === "assistant" ? row.role : null;
  const text = typeof row.text === "string" ? row.text : "";
  const id = typeof row.id === "string" ? row.id : "";
  if (!role || !id || !text.trim()) return null;
  return {
    id,
    role,
    text,
    messageId: typeof row.messageId === "string" ? row.messageId : null,
  };
}

export function readSavedThreads(): SavedOrbThread[] {
  try {
    const raw = localStorage.getItem(THREADS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      const row = record(item);
      if (!row || typeof row.id !== "string" || typeof row.title !== "string") return [];
      const lines = Array.isArray(row.lines) ? row.lines.flatMap((line) => {
        const parsedLine = parseLine(line);
        return parsedLine ? [parsedLine] : [];
      }) : [];
      return [{
        id: row.id,
        title: row.title,
        updatedAt: typeof row.updatedAt === "number" ? row.updatedAt : 0,
        lines,
      }];
    }).slice(0, THREAD_LIMIT);
  } catch {
    return [];
  }
}

export function writeSavedThreads(threads: SavedOrbThread[]) {
  try {
    localStorage.setItem(THREADS_KEY, JSON.stringify(threads.slice(0, THREAD_LIMIT)));
  } catch {
    /* Storage blocked: recent chats stay in memory for this page. */
  }
}

export function upsertSavedThread(thread: SavedOrbThread) {
  const next = [thread, ...readSavedThreads().filter((item) => item.id !== thread.id)].slice(0, THREAD_LIMIT);
  writeSavedThreads(next);
  return next;
}

export function threadTitleFromLines(lines: { role: string; text: string }[]) {
  const firstUser = lines.find((line) => line.role === "user" && line.text.trim());
  const title = (firstUser?.text ?? "New chat").trim().replace(/\s+/g, " ");
  return title.length > 48 ? `${title.slice(0, 45)}…` : title;
}
