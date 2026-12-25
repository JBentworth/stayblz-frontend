import type { ChallengeBreedFilter, ChallengeDivision, ChallengeDivisionFilter, ChallengeView } from "./types";
import { CHALLENGE_DIVISIONS } from "./types";

/** Divisions the current board needs. Initial Horses + one division loads only that division. */
export function divisionsNeededForBoard(opts: {
  view: ChallengeView;
  division: ChallengeDivisionFilter;
  searching: boolean;
}): ChallengeDivision[] {
  if (opts.searching || opts.view !== "horses" || opts.division === "ALL") {
    return [...CHALLENGE_DIVISIONS];
  }
  return [opts.division];
}

export function missingDivisions(
  needed: ChallengeDivision[],
  loaded: Array<{ division: string }>,
): ChallengeDivision[] {
  const have = new Set(loaded.map((board) => board.division));
  return needed.filter((division) => !have.has(division));
}

export function boardCacheKey(period: string, breed: ChallengeBreedFilter, division: ChallengeDivision): string {
  return `${period}::${breed}::${division}`;
}
