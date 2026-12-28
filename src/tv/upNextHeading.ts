import { zoneDay } from "../appTime";

/** A scheduled broadcast counts as "Starting soon" only inside this window before its start. */
export const STARTING_SOON_MS = 60 * 60_000;

export type UpNextHeading = "Starting soon" | "Later today" | "Tomorrow" | "Upcoming";

/**
 * Heading for the /tv "Up next" card. The card used to say "Starting soon" for any scheduled
 * broadcast, even one more than 6 hours away (SB-087: NYRA Talking Horses at 8:20 AM MST, seen at 2:04 AM).
 * Days are Mountain Time days, the zone every Stayblz time is shown in.
 * A start that has passed but is still listed as next (late start) stays "Starting soon".
 */
export function upNextHeading(startsAt: string | null | undefined, now: number = Date.now()): UpNextHeading {
  const start = startsAt ? Date.parse(startsAt) : NaN;
  if (!Number.isFinite(start)) return "Upcoming";
  if (start - now <= STARTING_SOON_MS) return "Starting soon";
  const days = zoneDay(start) - zoneDay(now);
  if (days <= 0) return "Later today";
  if (days === 1) return "Tomorrow";
  return "Upcoming";
}
