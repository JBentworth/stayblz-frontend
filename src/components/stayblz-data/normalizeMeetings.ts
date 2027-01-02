import type { Meeting, MeetingRace, Meetings, RaceCode } from "./formfavApi";

const RACE_CODES = new Set<RaceCode>(["gallops", "harness", "greyhounds"]);

function asText(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function asRaceCode(value: unknown): RaceCode {
  return typeof value === "string" && RACE_CODES.has(value as RaceCode) ? (value as RaceCode) : "gallops";
}

function normalizeRace(raw: unknown): MeetingRace | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const number = asNumber(row.number ?? row.raceNumber);
  return {
    ...(row as unknown as MeetingRace),
    number: number != null && Number.isInteger(number) ? number : null,
    name: asText(row.name ?? row.raceName),
    distance: asText(row.distance),
    raceClass: asText(row.raceClass ?? row.race_class),
    abandoned: row.abandoned === true,
    startTime: asText(row.startTime ?? row.start_time),
    timezone: asText(row.timezone),
    runners: asNumber(row.runners ?? row.numberOfRunners ?? row.field_size),
    conditions: asText(row.conditions) ?? undefined,
    wagers: asText(row.wagers) ?? undefined,
    surface: asText(row.surface) ?? undefined,
    sexRestriction: asText(row.sexRestriction) ?? undefined,
    sex_restriction: asText(row.sex_restriction) ?? undefined,
  };
}

function normalizeMeeting(raw: unknown): Meeting | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const races = Array.isArray(row.races) ? row.races.map(normalizeRace).filter((race): race is MeetingRace => !!race) : [];
  return {
    date: asText(row.date) ?? "",
    raceCode: asRaceCode(row.raceCode ?? row.race_code ?? row.code),
    timezone: asText(row.timezone) ?? "",
    track: asText(row.track),
    slug: asText(row.slug),
    country: asText(row.country),
    abandoned: row.abandoned === true,
    races,
  };
}

/** Meetings answers the Entries list can render. Missing arrays and odd field types become empty or text. */
export function normalizeMeetingsPayload(raw: unknown): Meetings {
  const body = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const meetings = Array.isArray(body.meetings)
    ? body.meetings.map(normalizeMeeting).filter((meeting): meeting is Meeting => !!meeting)
    : [];
  return {
    from: asText(body.from) ?? "",
    to: asText(body.to) ?? "",
    partial: body.partial === true,
    meetings,
    saved: body.saved === true,
    stale: body.stale === true,
    savedAt: asText(body.savedAt),
    updatedAt: asText(body.updatedAt),
    source: asText(body.source) ?? undefined,
  };
}
