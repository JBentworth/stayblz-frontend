import { zoneParts } from "../appTime";

/** Foaling year from a date, a year, or a stored foaled field. */
export function foalingYearOf(value: string | number | null | undefined): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value >= 1900 && value <= 2100) return value;
  const raw = String(value ?? "").trim();
  const match = raw.match(/\b(?:19|20)\d{2}\b/);
  if (!match) return null;
  const year = Number(match[0]);
  return year >= 1900 && year <= 2100 ? year : null;
}

/**
 * Racing age: Northern Hemisphere horses turn a year older on January 1.
 * A 2024 foal is 3 on January 1, 2027.
 */
export function racingAgeFromFoaled(value: string | number | null | undefined, nowYear: number = zoneParts().year): number | null {
  const year = foalingYearOf(value);
  if (year == null) return null;
  const age = nowYear - year;
  return age >= 0 && age <= 50 ? age : null;
}

export function racingAgeText(value: string | number | null | undefined, fallback = ""): string {
  const age = racingAgeFromFoaled(value);
  return age == null ? fallback : String(age);
}

/** Whole racing years, or null when the foaling year is missing. */
export function racingAgeYears(value: string | number | null | undefined, nowYear?: number): number | null {
  return nowYear == null ? racingAgeFromFoaled(value) : racingAgeFromFoaled(value, nowYear);
}

/** Foaling year from a racing age, using the January 1 rollover year. */
export function foalingYearFromRacingAge(age: number | null | undefined, nowYear = zoneParts().year): number | null {
  if (age == null || !Number.isFinite(age) || age <= 0) return null;
  const year = nowYear - Math.floor(age);
  return year >= 1900 && year <= 2100 ? year : null;
}
