/** Dates and times for meetings, in the viewer's own time zone. */
import { startsBetween, type Repeat } from "./repeat";
const time = (d: Date) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function dayWord(d: Date, now = new Date()) {
  const days = Math.round((startOfDay(d) - startOfDay(now)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

/** "Today at 3:00 PM – 3:45 PM", "Starts in 10 minutes", or "" for a start-now meeting. */
export function meetingTime(scheduledFor: string | null, minutes: number, liveNow = false) {
  if (!scheduledFor) return "";
  const start = new Date(scheduledFor);
  if (!Number.isFinite(start.getTime())) return "";
  const end = new Date(start.getTime() + minutes * 60_000);
  const untilStart = start.getTime() - Date.now();
  if (!liveNow && untilStart > 0 && untilStart < 60 * 60_000) {
    const m = Math.max(1, Math.round(untilStart / 60_000));
    return `Starts in ${m} minute${m === 1 ? "" : "s"} (${time(start)})`;
  }
  return `${dayWord(start)} at ${time(start)} – ${time(end)}`;
}

/** Badge parts for a list row: "NOV" / "18". */
export function dateBadge(iso: string) {
  const d = new Date(iso);
  return { month: d.toLocaleDateString([], { month: "short" }).toUpperCase(), day: String(d.getDate()) };
}

/** Upcoming = scheduled and not yet over (with a little grace). */
export function isUpcoming(scheduledFor: string | null, minutes: number, now = Date.now()) {
  if (!scheduledFor) return false;
  const start = Date.parse(scheduledFor);
  return Number.isFinite(start) && start + minutes * 60_000 + 15 * 60_000 > now;
}

export function ago(iso: string | null, now = Date.now()) {
  if (!iso) return "";
  const ms = Date.parse(iso.replace(/(\.\d{3})\d+/, "$1"));
  if (!Number.isFinite(ms)) return "";
  const minutes = Math.round((now - ms) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const d = new Date(ms);
  return `${dayWord(d)} at ${time(d)}`;
}

/** Local date + time inputs → an ISO instant. */
export function fromInputs(date: string, clock: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(clock)) return null;
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = clock.split(":").map(Number);
  const at = new Date(y, m - 1, d, h, min);
  return Number.isFinite(at.getTime()) ? at.toISOString() : null;
}
export function toInputs(iso: string | null) {
  const d = iso ? new Date(iso) : new Date(Date.now() + 60 * 60_000);
  if (!iso) d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, clock: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
export const timeZoneName = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, " ");
  } catch {
    return "your time zone";
  }
};

// ————— The week strip on the Paddock home —————
export const dayStart = (at: number | Date) => startOfDay(new Date(at));
export const weekStart = (at: number | Date) => {
  const d = new Date(dayStart(at));
  d.setDate(d.getDate() - d.getDay());
  return d.getTime();
};
export const addDays = (at: number, days: number) => {
  const d = new Date(at);
  d.setDate(d.getDate() + days);
  return d.getTime();
};
export const sameDay = (a: number | Date, b: number | Date) => dayStart(a) === dayStart(b);
/** "2:00 PM – 3:00 PM" */
export function timeRange(scheduledFor: string, minutes: number) {
  const start = new Date(scheduledFor);
  return `${time(start)} – ${time(new Date(start.getTime() + minutes * 60_000))}`;
}
/** "Tue, Nov 17" */
export const longDay = (at: number) => new Date(at).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
/** The current time, "7:54 PM". */
export const clockTime = (at: number) => time(new Date(at));

// ————— Repeating meetings and the mini calendar —————
export const monthStart = (at: number) => {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
};
export const addMonths = (at: number, months: number) => {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth() + months, 1).getTime();
};
/** "December 2026" */
export const monthName = (at: number) => new Date(at).toLocaleDateString([], { month: "long", year: "numeric" });
/** A day as the value of a date input, "2026-12-04". */
export const dayInput = (at: number) => {
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
/** The end of a day typed in a date input (the last day a meeting repeats), as an ISO instant. */
export function dayEndIso(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [y, m, d] = date.split("-").map(Number);
  const at = new Date(y, m - 1, d, 23, 59, 0);
  return Number.isFinite(at.getTime()) ? at.toISOString() : null;
}
const ordinal = (n: number) => {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${tail}`;
};
/** "Every Tuesday", "Every weekday", "Monthly on the 4th"… for a meeting that starts at `start`. */
export function repeatLabel(repeat: Repeat, start: number) {
  const d = new Date(start);
  const weekday = d.toLocaleDateString([], { weekday: "long" });
  switch (repeat) {
    case "daily":
      return "Every day";
    case "weekdays":
      return "Every weekday (Mon–Fri)";
    case "weekly":
      return `Every ${weekday}`;
    case "biweekly":
      return `Every other ${weekday}`;
    case "monthly":
      return d.getDate() > 28 ? `Monthly on the ${ordinal(d.getDate())} (or the month's last day)` : `Monthly on the ${ordinal(d.getDate())}`;
  }
}
/** Each date a meeting happens between `from` and `to` (ms). One-off meetings give their one date. */
export function meetingStarts(
  m: { scheduledFor: string | null; firstStart?: string | null; durationMinutes: number; repeat?: Repeat | null; repeatUntil?: string | null; timeZone?: string | null },
  from: number,
  to: number,
) {
  return startsBetween(
    {
      scheduledFor: m.repeat ? (m.firstStart ?? m.scheduledFor) : m.scheduledFor,
      durationMinutes: m.durationMinutes,
      repeat: m.repeat ?? null,
      repeatUntil: m.repeatUntil ?? null,
      timeZone: m.timeZone ?? null,
    },
    from,
    to,
  );
}
/** "10 minutes before", "1 day before". */
export const remindLabel = (minutes: number) =>
  minutes === 0 ? "No reminder" : minutes >= 1440 ? "1 day before" : minutes >= 60 ? `${minutes / 60} hour before` : `${minutes} minutes before`;
export const REMIND_CHOICES = [0, 5, 10, 15, 30, 60, 1440];
export const deviceTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
};
