import type { ClaimEntry } from "./parse";

export function stayblzScoreOf(entry: ClaimEntry): number | null {
  if (entry.stayblzScore != null) return entry.stayblzScore;
  if (entry.overallScore != null) return entry.overallScore;
  if (entry.relativeValueScore != null && entry.relativeValueScore >= 0 && entry.relativeValueScore <= 100) {
    return entry.relativeValueScore;
  }
  return null;
}

/** Board rank follows Stayblz Score, highest first. Missing scores stay after scored horses. */
export function compareBoardRank(left: ClaimEntry, right: ClaimEntry): number {
  const leftScore = stayblzScoreOf(left);
  const rightScore = stayblzScoreOf(right);
  if (leftScore != null || rightScore != null) {
    if (leftScore == null) return 1;
    if (rightScore == null) return -1;
    if (rightScore !== leftScore) return rightScore - leftScore;
  }
  const leftRank = left.standoutRank ?? Number.POSITIVE_INFINITY;
  const rightRank = right.standoutRank ?? Number.POSITIVE_INFINITY;
  if (leftRank !== rightRank) return leftRank - rightRank;
  return left.horseName.localeCompare(right.horseName);
}

/** Rank 1 of 13 is about the top 8%, not "Top 1%" for every card. */
export function poolPercentForRank(rank: number, poolSize: number): number | null {
  if (!Number.isFinite(rank) || !Number.isFinite(poolSize) || rank < 1 || poolSize < 1) return null;
  return Math.max(1, Math.ceil((rank / poolSize) * 100));
}

export function poolRankPhrase(rank: number, poolSize: number): string {
  const pct = poolPercentForRank(rank, poolSize);
  return pct == null ? "" : `Top ${pct}% of this week's pool`;
}

/** Midpoint of the shown range against the claim tag. */
export function claimPercentFromRange(lowUsd: number | null, highUsd: number | null, claimingPrice: number | null): number | null {
  if (claimingPrice == null || claimingPrice <= 0) return null;
  const mid = lowUsd != null && highUsd != null ? (lowUsd + highUsd) / 2 : lowUsd ?? highUsd;
  if (mid == null) return null;
  return Math.round(((mid - claimingPrice) / claimingPrice) * 100);
}
