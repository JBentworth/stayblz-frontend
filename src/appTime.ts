/**
 * Stayblz time: every date and time on every page is shown in US Mountain Time (Utah, America/Denver), on every
 * device, wherever the viewer is (user decision 2026-12-09: "American time only"). The phone's or computer's own
 * time zone is never used for showing or working out dates.
 *
 * - Format instants with `fmt(at, options)` / `fmtDate` / `fmtTime` / `fmtDateTime` (or pass `{ ...zoned }` to a
 *   toLocale…String call): en-US wording, Mountain Time.
 * - Calendar maths (today, tomorrow, start of a day or week, "same day") uses `zoneParts`, `zoneDay`,
 *   `zoneStartOfDay`, `addZoneDays`, `zonedTime` — never Date#getHours/getDate/setHours, which use the device's zone.
 * - Date-only values from the API ("2026-12-09", race days) are calendar dates, not instants: show them with
 *   `fmtDay` (no zone shift).
 */
export const APP_ZONE = "America/Denver";
export const APP_LOCALE = "en-US";
/** Spread into toLocale…String options: `d.toLocaleDateString(APP_LOCALE, { month: "short", ...zoned })`. */
export const zoned = { timeZone: APP_ZONE } as const;

type At = Date | number | string;
const toDate = (at: At) => (at instanceof Date ? at : new Date(typeof at === "string" ? Date.parse(at.replace(/(\.\d{3})\d+/, "$1")) : at));

const cache = new Map<string, Intl.DateTimeFormat>();
function formatter(options: Intl.DateTimeFormatOptions, zone = APP_ZONE) {
  const key = zone + JSON.stringify(options);
  let f = cache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(APP_LOCALE, { ...options, timeZone: zone });
    cache.set(key, f);
  }
  return f;
}

/** Any instant, in Mountain Time. Empty for an invalid date. */
export function fmt(at: At, options: Intl.DateTimeFormatOptions) {
  const d = toDate(at);
  return Number.isFinite(d.getTime()) ? formatter(options).format(d) : "";
}
/** "Dec 9, 2026" by default. */
export const fmtDate = (at: At, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) => fmt(at, options);
/** "3:05 PM". */
export const fmtTime = (at: At, options: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" }) => fmt(at, options);
/** "Dec 9, 2026, 3:05 PM". */
export const fmtDateTime = (
  at: At,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" },
) => fmt(at, options);
/** A calendar date from the API ("2026-12-09"), shown as that same date everywhere. */
export function fmtDay(day: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day ?? "");
  if (!match) return "";
  return formatter(options, "UTC").format(new Date(Date.UTC(+match[1], +match[2] - 1, +match[3], 12)));
}

/** A field that may hold a calendar date or an instant: the date stays as it is, the instant is shown in Mountain Time. */
export const fmtDayOrDate = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value ?? "") ? fmtDay(value) : fmtDate(value));

/** "MST" in winter, "MDT" in summer. */
export function zoneAbbr(at: At = Date.now()) {
  const part = formatter({ timeZoneName: "short" }).formatToParts(toDate(at)).find((p) => p.type === "timeZoneName");
  return part?.value ?? "MT";
}
/** The words used next to times: "Mountain Time (Utah)". */
export const ZONE_LABEL = "Mountain Time (Utah)";

export interface ZoneParts {
  year: number;
  /** 1–12 */
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
}
const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
/** The wall clock in Utah at an instant. */
export function zoneParts(at: At = Date.now()): ZoneParts {
  const d = toDate(at);
  const parts: Record<string, string> = {};
  for (const p of formatter({ year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", weekday: "short", hourCycle: "h23" }).formatToParts(d))
    parts[p.type] = p.value;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    weekday: WEEKDAYS[parts.weekday] ?? 0,
  };
}

/** Utah's offset from UTC at an instant, in ms (−7 h in winter, −6 h in summer). */
function offsetAt(ms: number) {
  const p = zoneParts(ms);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return wall - (ms - (((ms % 60_000) + 60_000) % 60_000));
}
/** A Utah wall-clock time → the instant (ms). Month is 1–12; days and months may overflow (Dec 32 = Jan 1). */
export function zonedTime(year: number, month: number, day: number, hour = 0, minute = 0) {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  let at = wall - offsetAt(wall);
  // Once more, for the hours around a daylight-saving change.
  at = wall - offsetAt(at);
  return at;
}
/** A whole-day number for the Utah date at an instant (for "today", "tomorrow", day differences). */
export function zoneDay(at: At = Date.now()) {
  const p = zoneParts(at);
  return Math.round(Date.UTC(p.year, p.month - 1, p.day) / 86_400_000);
}
/** The instant the Utah day containing `at` began. */
export function zoneStartOfDay(at: At = Date.now()) {
  const p = zoneParts(at);
  return zonedTime(p.year, p.month, p.day);
}
/** The same Utah wall-clock time `days` later (calendar days, safe across daylight saving). */
export function addZoneDays(at: At, days: number) {
  const p = zoneParts(at);
  return zonedTime(p.year, p.month, p.day + days, p.hour, p.minute);
}
export const sameZoneDay = (a: At, b: At) => zoneDay(a) === zoneDay(b);

const pad = (n: number) => String(n).padStart(2, "0");
/** The Utah date of an instant as a date-input value, "2026-12-09". */
export function zoneDateInput(at: At = Date.now()) {
  const p = zoneParts(at);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}
/** The Utah time of an instant as a time-input value, "15:05". */
export function zoneTimeInput(at: At = Date.now()) {
  const p = zoneParts(at);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}
/** Date + time inputs read as Utah time → ISO instant (null when they aren't valid). */
export function fromZoneInputs(date: string, clock = "00:00") {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(clock)) return null;
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = clock.split(":").map(Number);
  const at = zonedTime(y, m, d, h, min);
  return Number.isFinite(at) ? new Date(at).toISOString() : null;
}
/** A `datetime-local` value ("2026-12-09T15:05") for an instant, in Utah time. */
export const zoneDateTimeInput = (at: At) => `${zoneDateInput(at)}T${zoneTimeInput(at)}`;
/** A `datetime-local` value read as Utah time → ISO instant. */
export function fromZoneDateTimeInput(value: string) {
  const [date, clock] = (value ?? "").split("T");
  return fromZoneInputs(date ?? "", (clock ?? "").slice(0, 5));
}
