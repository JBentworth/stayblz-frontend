import type { OverviewRace } from "../stayblz-data/formfavApi";

/**
 * True when this race has not reached post time yet.
 * `startTime` is an instant, so the comparison is timezone-correct.
 * A race with no start time stays listed on its race day and later days.
 */
export function raceStillUpcoming(race: Pick<OverviewRace, "date" | "startTime">, now = Date.now()): boolean {
  if (race.startTime) {
    const at = Date.parse(race.startTime);
    if (Number.isFinite(at)) return at > now;
  }
  const day = (race.date ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return true;
  const today = new Date(now).toISOString().slice(0, 10);
  return day >= today;
}

export function upcomingRaces<T extends Pick<OverviewRace, "date" | "startTime">>(rows: T[], now = Date.now()): T[] {
  return rows.filter((race) => raceStillUpcoming(race, now));
}
