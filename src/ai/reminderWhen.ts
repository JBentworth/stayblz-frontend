/** Reminder due times in Stayblz Mountain Time (America/Denver). */

import { addZoneDays, fmt, fmtTime, fromZoneDateTimeInput, zoneDateTimeInput, zoneParts, zonedTime } from "../appTime";

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;

function isoAt(ms: number) {
  return new Date(ms).toISOString();
}

/** Tomorrow at 9:00 AM Mountain Time. */
export function defaultReminderDueAt(now = Date.now()) {
  const p = zoneParts(now);
  return isoAt(addZoneDays(zonedTime(p.year, p.month, p.day, 9, 0), 1));
}

export function reminderDueInHours(hours: number, now = Date.now()) {
  return isoAt(now + hours * 60 * 60_000);
}

export function reminderDueTomorrowAt(hour: number, minute = 0, now = Date.now()) {
  const p = zoneParts(now);
  return isoAt(zonedTime(p.year, p.month, p.day + 1, hour, minute));
}

/** `datetime-local` value for an ISO instant, in Mountain Time. */
export function reminderDateTimeInput(iso: string) {
  return zoneDateTimeInput(iso);
}

/** A `datetime-local` value read as Mountain Time → ISO instant. */
export function reminderDueFromInput(value: string) {
  return fromZoneDateTimeInput(value);
}

/** "Sat, Dec 26 · 12:00 PM MT" */
export function formatReminderDue(iso: string | null | undefined) {
  if (!iso) return "";
  const weekday = fmt(iso, { weekday: "short" });
  const day = fmt(iso, { month: "short", day: "numeric" });
  const time = fmtTime(iso);
  if (!weekday || !day || !time) return "";
  return `${weekday}, ${day} · ${time} MT`;
}

function clockFromMatch(hourRaw: string, minuteRaw: string | undefined, meridiem: string | undefined) {
  let hour = Number(hourRaw);
  const minute = minuteRaw ? Number(minuteRaw) : 0;
  if (!Number.isFinite(hour) || hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  const ap = (meridiem ?? "").toLowerCase();
  if (ap === "pm" && hour < 12) hour += 12;
  if (ap === "am" && hour === 12) hour = 0;
  if (!ap && hour <= 12 && hourRaw.length <= 2 && hour < 1) return null;
  return { hour, minute };
}

function dayOffsetFromPhrase(text: string, now: number): number | null {
  if (/\btomorrow\b/.test(text)) return 1;
  if (/\btoday\b/.test(text) || /\btonight\b/.test(text)) return 0;
  const here = zoneParts(now);
  const todayIndex = WEEKDAYS.indexOf(
    new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "America/Denver" }).format(now).toLowerCase() as (typeof WEEKDAYS)[number],
  );
  for (let i = 0; i < WEEKDAYS.length; i += 1) {
    if (!new RegExp(`\\b${WEEKDAYS[i]}\\b`).test(text)) continue;
    let delta = (i - (todayIndex >= 0 ? todayIndex : here.weekday) + 7) % 7;
    if (delta === 0) delta = 7;
    return delta;
  }
  return null;
}

/**
 * Read a due time from a reminder title such as "tomorrow at noon" or "today at 3pm".
 * Returns an ISO instant, or null when the title has no usable date/time phrase.
 */
export function parseReminderPhrase(title: string, now = Date.now()): string | null {
  const text = title.toLowerCase().replace(/\s+/g, " ").trim();
  if (!text) return null;

  if (/\bin\s+(?:an|1)\s+hour\b/.test(text) || /\bin\s+one\s+hour\b/.test(text)) {
    return reminderDueInHours(1, now);
  }
  const inHours = text.match(/\bin\s+(\d{1,2})\s+hours?\b/);
  if (inHours) {
    const hours = Number(inHours[1]);
    if (hours >= 1 && hours <= 48) return reminderDueInHours(hours, now);
  }

  const noon = /\b(?:at\s+)?noon\b/.test(text);
  const midnight = /\b(?:at\s+)?midnight\b/.test(text);
  const clock = text.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) || text.match(/\bat\s+(\d{1,2})(?::(\d{2}))\b/);
  let hour: number | null = null;
  let minute = 0;
  if (noon) {
    hour = 12;
  } else if (midnight) {
    hour = 0;
  } else if (clock) {
    const parsed = clockFromMatch(clock[1], clock[2], clock[3]);
    if (!parsed) return null;
    hour = parsed.hour;
    minute = parsed.minute;
  }

  const dayOffset = dayOffsetFromPhrase(text, now);
  if (dayOffset == null && hour == null) return null;

  const p = zoneParts(now);
  if (dayOffset == null && hour != null) {
    const todayAt = zonedTime(p.year, p.month, p.day, hour, minute);
    return isoAt(todayAt > now ? todayAt : zonedTime(p.year, p.month, p.day + 1, hour, minute));
  }

  const offset = dayOffset ?? 0;
  const useHour = hour ?? (/\btonight\b/.test(text) ? 19 : 9);
  const useMinute = hour == null ? 0 : minute;
  return isoAt(zonedTime(p.year, p.month, p.day + offset, useHour, useMinute));
}
