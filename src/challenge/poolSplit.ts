export type ChallengePoolSplit = {
  bonusPoolPct: number;
  adminReservePct: number;
};

/** Live Bonus Pool / Admin Reserve copy. Returns null until config or pool-summary resolves. */
export function challengePoolSplitCopy(split: ChallengePoolSplit | null | undefined): string | null {
  if (!split) return null;
  if (!Number.isFinite(split.bonusPoolPct) || !Number.isFinite(split.adminReservePct)) return null;
  return `${split.bonusPoolPct}% Bonus Pool · ${split.adminReservePct}% Admin Reserve`;
}

export function resolvedChallengePoolSplit(
  ...sources: Array<{ pursePoolSplit?: number; adminReserveSplit?: number; bonusPoolPct?: number; adminReservePct?: number } | null | undefined>
): ChallengePoolSplit | null {
  for (const source of sources) {
    if (!source) continue;
    const bonusPoolPct = source.pursePoolSplit ?? source.bonusPoolPct;
    const adminReservePct = source.adminReserveSplit ?? source.adminReservePct;
    if (typeof bonusPoolPct === "number" && typeof adminReservePct === "number") {
      return { bonusPoolPct, adminReservePct };
    }
  }
  return null;
}
