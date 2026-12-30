import { isEarningsNote } from "./earningsNote";
import type { HorseStats, RaceRecord } from "./api";

export const NO_RACE_RECORD_LINKED = "No race record linked yet";

type RaceRecordHorse = {
  raceData?: unknown;
  stats?: HorseStats | null;
};

/** Race rows that count as starts. Career-earnings notes are left out. */
export function recordedRaceRows(records: RaceRecord[] | null | undefined): RaceRecord[] {
  return (Array.isArray(records) ? records : []).filter(
    (race) => !race.earningsSummary && !isEarningsNote(race.raceName),
  );
}

/**
 * A community profile has a real race record when race data is linked, races
 * are recorded, or stored career figures are more than empty zeros.
 * Unlinked horses with no races and zeroed stats are unknown, not 0-0-0.
 */
export function communityRaceRecordKnown(horse: RaceRecordHorse, records: RaceRecord[]): boolean {
  if (records.length > 0) return true;
  if (horse.raceData) return true;
  const stats = horse.stats;
  if (!stats) return false;
  if ((stats.starts ?? 0) > 0) return true;
  if ((stats.wins ?? 0) > 0 || (stats.places ?? 0) > 0 || (stats.shows ?? 0) > 0) return true;
  if (stats.lastRace) return true;
  if ((stats.earningsCents ?? 0) > 0) return true;
  return false;
}

export function communityHeroStats(
  horse: RaceRecordHorse,
  records: RaceRecord[],
): { starts: number; wins: number; places: number; shows: number; lastRace: string | null } {
  if (records.length > 0) {
    return records.reduce(
      (sum, race) => {
        if (race.finish === 1) sum.wins += 1;
        else if (race.finish === 2) sum.places += 1;
        else if (race.finish === 3) sum.shows += 1;
        if (race.raceDate > (sum.lastRace ?? "")) sum.lastRace = race.raceDate;
        return sum;
      },
      { starts: records.length, wins: 0, places: 0, shows: 0, lastRace: null as string | null },
    );
  }
  const stats = horse.stats;
  if (communityRaceRecordKnown(horse, records) && stats) {
    return {
      starts: stats.starts ?? 0,
      wins: stats.wins ?? 0,
      places: stats.places ?? 0,
      shows: stats.shows ?? 0,
      lastRace: stats.lastRace ?? null,
    };
  }
  return { starts: 0, wins: 0, places: 0, shows: 0, lastRace: null };
}
