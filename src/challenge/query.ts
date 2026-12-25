import { breedQueryValue } from "./breed";
import type { ChallengeBreedFilter } from "./types";
import { isYtdPeriod } from "./types";

/**
 * Live Challenge reads. Quarterly boards keep `quarter=YYYY-Qn`.
 * Full-year boards use backend PR #357: `period=ytd`, or `period=YYYY-YTD`
 * when a specific year is selected.
 */
export function challengePeriodSearchParams(period: string, year?: number, breed?: ChallengeBreedFilter | null): URLSearchParams {
  const query = !isYtdPeriod(period)
    ? new URLSearchParams({ quarter: period })
    : (() => {
        const namedYear = /^(\d{4})-YTD$/i.exec(period.trim());
        if (namedYear) return new URLSearchParams({ period: `${namedYear[1]}-YTD` });
        if (year != null && Number.isInteger(year)) return new URLSearchParams({ period: `${year}-YTD` });
        return new URLSearchParams({ period: "ytd" });
      })();
  const selected = breedQueryValue(breed);
  if (selected) query.set("breed", selected);
  return query;
}

export function challengePoolSummaryPath(period: string, year?: number, breed?: ChallengeBreedFilter | null): string {
  return `/api/challenge/pool-summary?${challengePeriodSearchParams(period, year, breed)}`;
}

export function challengeLeaderboardPath(division: string, period: string, year?: number, breed?: ChallengeBreedFilter | null): string {
  const query = challengePeriodSearchParams(period, year, breed);
  query.set("division", division);
  return `/api/challenge/leaderboard?${query}`;
}

/** Horse-profile lookup. `optional=1` asks the backend to return `{ nominated: false }` instead of 404. */
export function challengeHorseProfilePath(horseId: string, quarter: string, optional = true): string {
  const query = new URLSearchParams({ quarter });
  if (optional) query.set("optional", "1");
  return `/api/challenge/horses/${encodeURIComponent(horseId)}?${query}`;
}
