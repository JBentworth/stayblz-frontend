import { zoneParts } from "../appTime";

/** North American racing age: horses age on January 1 of the current year. */
export function racingAge(foaledYear: number | null | undefined, year = zoneParts().year): number | null {
  if (foaledYear == null || !Number.isFinite(foaledYear) || foaledYear < 1900) return null;
  const age = year - foaledYear;
  return age >= 0 ? age : null;
}
