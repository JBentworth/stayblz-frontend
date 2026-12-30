import { fmtDay } from "../appTime";
import { actualStallionName } from "./stallionName";
import type { Cycle, Mare, Pregnancy } from "./types";

export const GESTATION_DAYS = 340;
/** Backend foal watch starts on day 320, which is 20 days before a 340-day due date. */
export const FOAL_WATCH_DAYS = 320;

export function calendarDay(value: string | null | undefined): string {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value ?? "");
  return match?.[1] ?? "";
}

export function addCalendarDays(day: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(calendarDay(day));
  if (!match) return "";
  const utc = Date.UTC(+match[1], +match[2] - 1, +match[3] + days);
  return new Date(utc).toISOString().slice(0, 10);
}

export function expectedFoalingFrom(day: string | null | undefined): string {
  const source = calendarDay(day);
  return source ? addCalendarDays(source, GESTATION_DAYS) : "";
}

export function foalWatchFromDue(due: string | null | undefined): string {
  const day = calendarDay(due);
  return day ? addCalendarDays(day, FOAL_WATCH_DAYS - GESTATION_DAYS) : "";
}

export function expectedFoalingIsCustom(conception: string | null | undefined, expected: string | null | undefined): boolean {
  const due = calendarDay(expected);
  const calculated = expectedFoalingFrom(conception);
  return Boolean(due && calculated && due !== calculated);
}

export function conceptionFollowsBreedDates(conception: string | null | undefined, breedDates: Array<string | null | undefined> | null | undefined): boolean {
  const day = calendarDay(conception);
  const latest = latestDay(breedDates);
  return !day || Boolean(latest && day === latest);
}

export function pregnancyDatesPayload(
  conception: string | null | undefined,
  expected: string | null | undefined,
  breedDates: Array<string | null | undefined> | null | undefined = [],
) {
  const nextConception = calendarDay(conception) || latestDay(breedDates);
  const nextDue = calendarDay(expected) || expectedFoalingFrom(nextConception);
  return {
    conceptionDate: nextConception || null,
    expectedFoalingDate: nextDue || null,
    foalWatchStartDate: foalWatchFromDue(nextDue) || null,
  };
}

export function cleanDays(values: Array<string | null | undefined> | null | undefined): string[] {
  const seen = new Set<string>();
  const days: string[] = [];
  for (const value of values ?? []) {
    const day = calendarDay(value);
    if (!day || seen.has(day)) continue;
    seen.add(day);
    days.push(day);
  }
  return days.sort();
}

export function latestDay(values: Array<string | null | undefined> | null | undefined): string {
  return cleanDays(values).at(-1) ?? "";
}

export function formatDays(values: Array<string | null | undefined> | null | undefined): string {
  return cleanDays(values)
    .map((day) => fmtDay(day))
    .filter(Boolean)
    .join(", ");
}

export function formatDay(value: string | null | undefined): string {
  const day = calendarDay(value);
  return day ? fmtDay(day) : "";
}

export type MareDateFallback = {
  pregnancy?: Pregnancy | null;
  pregnancies?: Pregnancy[];
  cycles?: Cycle[];
};

function pregnancyFor(mare: Mare, fallback?: MareDateFallback): Pregnancy | null {
  if (fallback?.pregnancy) return fallback.pregnancy;
  const list = fallback?.pregnancies ?? [];
  if (mare.pregnancyId) {
    const match = list.find((item) => item.id === mare.pregnancyId);
    if (match) return match;
  }
  return (
    list.find(
      (item) =>
        item.carryingHorseId === mare.memberHorseId &&
        (item.status === "in_foal" || item.status === "foal_watch" || item.status === "foaled"),
    ) ?? null
  );
}

function cyclesFor(mare: Mare, fallback?: MareDateFallback): Cycle[] {
  return (fallback?.cycles ?? []).filter((cycle) => cycle.memberHorseId === mare.memberHorseId);
}

function latestCycle(mare: Mare, fallback?: MareDateFallback): Cycle | null {
  const cycles = cyclesFor(mare, fallback);
  if (!cycles.length) return null;
  return [...cycles].sort((a, b) => {
    const aDay = latestDay(a.breedingDates) || a.updatedAt;
    const bDay = latestDay(b.breedingDates) || b.updatedAt;
    return aDay.localeCompare(bDay);
  }).at(-1) ?? null;
}

export function mareInFoalTo(mare: Mare, fallback?: MareDateFallback): string {
  const named = actualStallionName(mare.inFoalTo);
  if (named) return named;
  const pregnancy = pregnancyFor(mare, fallback);
  const fromPregnancy = actualStallionName(pregnancy?.stallionName);
  if (fromPregnancy) return fromPregnancy;
  return actualStallionName(latestCycle(mare, fallback)?.stallionName);
}

export function mareBreedDates(mare: Mare, fallback?: MareDateFallback): string[] {
  const own = cleanDays(mare.breedDates);
  if (own.length) return own;
  const pregnancyDates = cleanDays(pregnancyFor(mare, fallback)?.breedDates);
  if (pregnancyDates.length) return pregnancyDates;
  return cleanDays(latestCycle(mare, fallback)?.breedingDates);
}

export function mareConceptionDate(mare: Mare, fallback?: MareDateFallback): string {
  return calendarDay(mare.conceptionDate) || calendarDay(pregnancyFor(mare, fallback)?.conceptionDate) || latestDay(mareBreedDates(mare, fallback));
}

export function mareExpectedFoalingDate(mare: Mare, fallback?: MareDateFallback): string {
  return (
    calendarDay(mare.expectedFoalingDate) ||
    calendarDay(pregnancyFor(mare, fallback)?.expectedFoalingDate) ||
    expectedFoalingFrom(mareConceptionDate(mare, fallback))
  );
}

export function mareFoaledAt(mare: Mare, fallback?: MareDateFallback): string {
  return calendarDay(mare.foaledAt) || calendarDay(pregnancyFor(mare, fallback)?.foaledAt);
}

export function mareCardSummary(mare: Mare, fallback?: MareDateFallback): string[] {
  const status = mare.reproductiveStatus;
  if (status === "in_foal" || status === "foal_watch") {
    const stallion = mareInFoalTo(mare, fallback);
    const breedDates = mareBreedDates(mare, fallback);
    const conception = mareConceptionDate(mare, fallback);
    const due = mareExpectedFoalingDate(mare, fallback);
    const lines = [stallion ? `In foal to ${stallion}` : "Stallion not set yet"];
    if (breedDates.length) lines.push(`Bred ${formatDays(breedDates)}`);
    else if (conception) lines.push(`Bred ${formatDay(conception)}`);
    if (due) lines.push(`Due ${formatDay(due)}`);
    return lines;
  }
  if (status === "foaled") {
    const foaled = mareFoaledAt(mare, fallback);
    const stallion = mareInFoalTo(mare, fallback);
    const lines: string[] = [];
    if (foaled) lines.push(stallion ? `Foaled ${formatDay(foaled)} · ${stallion}` : `Foaled ${formatDay(foaled)}`);
    else if (stallion) lines.push(`Sire ${stallion}`);
    return lines;
  }
  return [];
}
