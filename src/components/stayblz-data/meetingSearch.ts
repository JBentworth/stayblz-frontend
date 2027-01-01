import type { Meeting, MeetingRace, RaceDetail } from "./formfavApi";

export const MEETING_SEARCH_PLACEHOLDER = "Search tracks, horses, jockeys, trainers...";

function fold(value: string) {
  return value.trim().toLowerCase();
}

function includes(hay: string | null | undefined, needle: string) {
  return Boolean(typeof hay === "string" && hay && fold(hay).includes(needle));
}

function runnerText(raw: unknown): string[] {
  if (!raw || typeof raw !== "object") return [];
  const row = raw as Record<string, unknown>;
  return [row.name, row.horseName, row.horse_name, row.jockey, row.trainer]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0);
}

export function raceKey(meeting: Meeting, race: MeetingRace) {
  return `${meeting.date}|${meeting.slug}|${meeting.raceCode}|${race?.number ?? ""}`;
}

export function raceMatches(race: MeetingRace, query: string, detail?: RaceDetail | null) {
  const needle = fold(query);
  if (!needle) return true;
  if (!race || typeof race !== "object") return false;
  if (includes(race.name, needle) || includes(race.raceClass, needle)) return true;
  const listed = (race as MeetingRace & { field?: unknown; entries?: unknown }).field ?? (race as MeetingRace & { entries?: unknown }).entries;
  if (Array.isArray(listed) && listed.some((runner) => runnerText(runner).some((value) => includes(value, needle)))) return true;
  return Boolean(detail?.form.runners.some((runner) => runnerText(runner).some((value) => includes(value, needle))));
}

export function meetingMatches(meeting: Meeting, query: string, details?: Map<string, RaceDetail>) {
  const needle = fold(query);
  if (!needle) return true;
  if (includes(meeting.track, needle) || includes(meeting.slug, needle)) return true;
  return (Array.isArray(meeting.races) ? meeting.races : []).some((race) => raceMatches(race, needle, details?.get(raceKey(meeting, race))));
}

export function filterMeetingRaces(meeting: Meeting, query: string, details?: Map<string, RaceDetail>) {
  const needle = fold(query);
  const races = Array.isArray(meeting.races) ? meeting.races : [];
  if (!needle || includes(meeting.track, needle) || includes(meeting.slug, needle)) return races;
  return races.filter((race) => raceMatches(race, needle, details?.get(raceKey(meeting, race))));
}

/** Meetings with no races stay off the Entries list. */
export function meetingHasRaces(meeting: Meeting) {
  return Array.isArray(meeting?.races) && meeting.races.length > 0;
}

export function titleCaseLabel(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/(^|[\s/'(-])([a-z])/g, (_, prefix: string, letter: string) => prefix + letter.toUpperCase());
}

/** Line 2 of a race row: post time, distance, surface, and Title Case class only when the title does not already say it. */
export function raceRowMeta(
  race: MeetingRace,
  parts: { clock?: string | null; distance?: string | null; surface?: string | null },
) {
  const title = (typeof race.name === "string" ? race.name : "").trim().toLowerCase();
  const raceClass = typeof race.raceClass === "string" ? race.raceClass.trim() : "";
  const classLabel = raceClass ? titleCaseLabel(raceClass) : "";
  const showClass = Boolean(classLabel) && !title.includes(raceClass.toLowerCase()) && classLabel.toLowerCase() !== title;
  return [parts.clock, parts.distance, parts.surface, showClass ? classLabel : null].filter(Boolean).join(" · ");
}

export function dayPillLabel(date: string, today: string, tracks: number) {
  if (date === today) return `Today · ${tracks}`;
  const at = new Date(`${date}T12:00:00Z`);
  const weekday = at.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  const month = at.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
  const day = at.toLocaleDateString("en-US", { day: "numeric", timeZone: "UTC" });
  return `${weekday} ${month} ${day} · ${tracks}`;
}

export function wagerParts(value: string | null | undefined) {
  if (!value?.trim()) return [];
  return value
    .split(/\s*\/\s*|\s*,\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function raceConditions(raw: unknown) {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  for (const key of ["conditions", "restrictions", "raceConditions", "race_conditions", "ageSexRestriction", "age_sex_restriction"]) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function raceWagers(raw: unknown) {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  for (const key of ["wagers", "wagerMenu", "wager_menu", "wagerText", "wager_text"]) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}
