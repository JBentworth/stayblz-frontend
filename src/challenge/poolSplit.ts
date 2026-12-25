import { DEFAULT_ADMIN_RESERVE_SPLIT, DEFAULT_BONUS_POOL_SPLIT } from "./wavePricing";

/** Original Stage 1 Challenge row used 70/30. Live v2 is 80% Bonus Pool / 20% Admin Reserve. */
export const STALE_BONUS_POOL_SPLIT = 70;
export const STALE_ADMIN_RESERVE_SPLIT = 30;

export type PoolSplit = {
  pursePoolSplit: number;
  adminReserveSplit: number;
};

export function isStaleStage1Split(pursePoolSplit: number, adminReserveSplit: number): boolean {
  return pursePoolSplit === STALE_BONUS_POOL_SPLIT && adminReserveSplit === STALE_ADMIN_RESERVE_SPLIT;
}

/** Public Challenge pages show the live v2 split. Missing or leftover Stage 1 70/30 values fall back to 80/20. */
export function displayPoolSplit(pursePoolSplit?: number | null, adminReserveSplit?: number | null): PoolSplit {
  const bonus = typeof pursePoolSplit === "number" && Number.isFinite(pursePoolSplit) ? pursePoolSplit : DEFAULT_BONUS_POOL_SPLIT;
  const admin = typeof adminReserveSplit === "number" && Number.isFinite(adminReserveSplit) ? adminReserveSplit : DEFAULT_ADMIN_RESERVE_SPLIT;
  if (isStaleStage1Split(bonus, admin) || bonus + admin !== 100) {
    return { pursePoolSplit: DEFAULT_BONUS_POOL_SPLIT, adminReserveSplit: DEFAULT_ADMIN_RESERVE_SPLIT };
  }
  return { pursePoolSplit: bonus, adminReserveSplit: admin };
}

export function poolSplitCopy(pursePoolSplit?: number | null, adminReserveSplit?: number | null): string {
  const split = displayPoolSplit(pursePoolSplit, adminReserveSplit);
  return `${split.pursePoolSplit}% Bonus Pool · ${split.adminReserveSplit}% Admin Reserve`;
}
