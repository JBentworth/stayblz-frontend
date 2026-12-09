import { api } from "../../api";
import { fmt, zoneParts, zoneTimeInput, zonedTime } from "../../appTime";

/** Scheduled updates (backend routes/chatSchedule.ts). Only a few accounts can use it; the rest get "not found". */
export type ScheduleChatKind = "personal" | "team";
export interface ScheduleTarget {
  kind: ScheduleChatKind;
  id: string;
  stableId: string | null;
}
export interface ScheduledNote {
  slot: 1 | 2 | 3;
  body: string;
  enabled: boolean;
  /** "HH:MM", Philippine time. */
  sendAt: string;
  chat: ScheduleTarget | null;
  keepAfterSend: boolean;
  /** The next time it goes out (ISO). */
  nextAt: string;
  /** "Skip next" is on for this time (ISO), or null. */
  skippingAt: string | null;
  updatedAt: string | null;
}
export interface ScheduleChat extends ScheduleTarget {
  title: string;
  group: boolean;
  stableName: string | null;
}
export interface ScheduleLogEntry {
  id: string;
  slot: number;
  /** The scheduled time, or null for "Send now". */
  dueAt: string | null;
  status: "sent" | "empty" | "missed" | "failed";
  chat: ScheduleTarget | null;
  preview: string | null;
  detail: string | null;
  at: string;
}
export interface ScheduleState {
  zone: string;
  lateMinutes: number;
  now: string;
  notes: ScheduledNote[];
  chats: ScheduleChat[];
  chatsError?: boolean;
  history: ScheduleLogEntry[];
}
export type NoteChange = Partial<Pick<ScheduledNote, "body" | "enabled" | "sendAt" | "keepAfterSend">> & {
  chat?: ScheduleTarget | null;
};

const base = "/api/messages/scheduled";
export const scheduleApi = {
  load: (signal?: AbortSignal) => api.get<ScheduleState>(base, { signal }),
  save: (slot: number, change: NoteChange) => api.put<{ note: ScheduledNote }>(`${base}/${slot}`, change),
  skip: (slot: number, skip: boolean) => api.post<{ note: ScheduledNote }>(`${base}/${slot}/skip`, { skip }),
  sendNow: (slot: number) => api.post<{ note: ScheduledNote; entry: ScheduleLogEntry | null }>(`${base}/${slot}/send`, {}),
};

export const sameTarget = (a: ScheduleTarget | null | undefined, b: ScheduleTarget | null | undefined) =>
  !!a && !!b && a.kind === b.kind && a.id === b.id && (a.kind === "personal" || a.stableId === b.stableId);
export const targetKey = (t: ScheduleTarget) => `${t.kind}:${t.stableId ?? ""}:${t.id}`;

/** "21:00" → "9:00 PM" (no zone change). */
export function clockLabel(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
/**
 * The server keeps each note's time as a Philippine clock time (UTC+8 all year, lib/chatSchedule.ts). Like every
 * Stayblz page, this screen shows and edits it in Utah time (Mountain Time); these two convert, for today's date.
 */
const PH_OFFSET_MS = 8 * 3_600_000;
const pad = (n: number) => String(n).padStart(2, "0");
/** "21:00" (Philippine clock) → the Utah clock at that moment today, "06:00". */
export function phToUtah(hhmm: string, now = Date.now()) {
  const [h, m] = hhmm.split(":").map(Number);
  const ph = new Date(now + PH_OFFSET_MS);
  return zoneTimeInput(Date.UTC(ph.getUTCFullYear(), ph.getUTCMonth(), ph.getUTCDate(), h, m) - PH_OFFSET_MS);
}
/** "06:00" (Utah clock) → the Philippine clock at that moment today, "21:00". */
export function utahToPh(hhmm: string, now = Date.now()) {
  const [h, m] = hhmm.split(":").map(Number);
  const today = zoneParts(now);
  const ph = new Date(zonedTime(today.year, today.month, today.day, h, m) + PH_OFFSET_MS);
  return `${pad(ph.getUTCHours())}:${pad(ph.getUTCMinutes())}`;
}
/** "Wed, Dec 9, 6:00 AM MST". */
export const inUtah = (iso: string, withDay = true) =>
  fmt(iso, { ...(withDay ? { weekday: "short", month: "short", day: "numeric" } : {}), hour: "numeric", minute: "2-digit", timeZoneName: "short" });
/** "in 3 h 12 min", "in 4 min", "now". */
export function untilText(iso: string, now = Date.now()) {
  const mins = Math.round((Date.parse(iso) - now) / 60_000);
  if (mins <= 0) return "any moment now";
  if (mins < 60) return `in ${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `in ${h} h${m ? ` ${m} min` : ""}`;
}
