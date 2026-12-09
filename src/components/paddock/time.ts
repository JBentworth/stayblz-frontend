/** Dates and times for meetings, always in Utah time (Mountain Time, appTime.ts), whatever the device's zone. */
import {
  APP_ZONE,
  ZONE_LABEL,
  addZoneDays,
  fmt,
  fmtTime,
  fromZoneInputs,
  sameZoneDay,
  zoneAbbr,
  zoneDateInput,
  zoneDay,
  zoneParts,
  zoneStartOfDay,
  zoneTimeInput,
  zonedTime,
} from "../../appTime";
import { startsBetween, type Repeat } from "./repeat";
const time = (d: Date) => fmtTime(d);

export function dayWord(d: Date, now = new Date()) {
  const days = zoneDay(d) - zoneDay(now);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  return fmt(d, { weekday: "short", month: "short", day: "numeric", year: zoneParts(d).year === zoneParts(now).year ? undefined : "numeric" });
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
  return `${dayWord(start)} at ${time(start)} – ${time(end)} ${zoneAbbr(start)}`;
}

/** Badge parts for a list row: "NOV" / "18". */
export function dateBadge(iso: string) {
  const d = new Date(iso);
  return { month: fmt(d, { month: "short" }).toUpperCase(), day: String(zoneParts(d).day) };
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

/** Date + time inputs (Utah time) → an ISO instant. */
export const fromInputs = (date: string, clock: string) => fromZoneInputs(date, clock);
/** A meeting's start as Utah date + time inputs; a new one starts at the next half hour, an hour from now. */
export function toInputs(iso: string | null) {
  let at = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(at)) {
    const p = zoneParts(Date.now() + 60 * 60_000);
    at = zonedTime(p.year, p.month, p.day, p.hour, p.minute < 30 ? 30 : 60);
  }
  return { date: zoneDateInput(at), clock: zoneTimeInput(at) };
}
/** "Mountain Time (Utah, MST)". */
export const timeZoneName = (at = Date.now()) => ZONE_LABEL.replace(")", `, ${zoneAbbr(at)})`);

// ————— The week strip on the Paddock home —————
export const dayStart = (at: number | Date) => zoneStartOfDay(at);
/** The Sunday that starts this Utah week. */
export const weekStart = (at: number | Date) => {
  const p = zoneParts(at);
  return zonedTime(p.year, p.month, p.day - p.weekday);
};
export const addDays = (at: number, days: number) => addZoneDays(at, days);
export const sameDay = (a: number | Date, b: number | Date) => sameZoneDay(a, b);
/** "2:00 PM – 3:00 PM" */
export function timeRange(scheduledFor: string, minutes: number) {
  const start = new Date(scheduledFor);
  return `${time(start)} – ${time(new Date(start.getTime() + minutes * 60_000))}`;
}
/** "Tue, Nov 17" */
export const longDay = (at: number) => fmt(at, { weekday: "short", month: "short", day: "numeric" });
/** The current time, "7:54 PM". */
export const clockTime = (at: number) => time(new Date(at));

// ————— Repeating meetings and the mini calendar —————
export const monthStart = (at: number) => {
  const p = zoneParts(at);
  return zonedTime(p.year, p.month, 1);
};
export const addMonths = (at: number, months: number) => {
  const p = zoneParts(at);
  return zonedTime(p.year, p.month + months, 1);
};
/** "December 2026" */
export const monthName = (at: number) => fmt(at, { month: "long", year: "numeric" });
/** A day as the value of a date input, "2026-12-04" (Utah date). */
export const dayInput = (at: number) => zoneDateInput(at);
/** The end of a day typed in a date input (the last day a meeting repeats), as an ISO instant. */
export const dayEndIso = (date: string) => fromZoneInputs(date, "23:59");
const ordinal = (n: number) => {
  const tail = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${tail}`;
};
/** "Every Tuesday", "Every weekday", "Monthly on the 4th"… for a meeting that starts at `start`. */
export function repeatLabel(repeat: Repeat, start: number) {
  const weekday = fmt(start, { weekday: "long" });
  const date = zoneParts(start).day;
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
      return date > 28 ? `Monthly on the ${ordinal(date)} (or the month's last day)` : `Monthly on the ${ordinal(date)}`;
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
/** New meetings repeat on Utah's calendar (the zone every Stayblz page shows). */
export const meetingTimeZone = () => APP_ZONE;
