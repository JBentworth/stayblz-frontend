/**
 * Stayblz TV is free for every member. Flip this to true to restore the TV Pass
 * paywall, the Plans offer, and the featured-broadcast gate.
 */
export const TV_PASS_REQUIRED = false;

export function isTvPassPlan(item: { family?: string | null; features?: readonly string[] | null }): boolean {
  return item.family === "tv" || (item.features ?? []).includes("tv.watch");
}

/** Plans a member can buy. TV Pass stays in the catalog for restore, but is hidden while TV is free. */
export function offeredPlans<T extends { kind: string; family?: string | null; features?: readonly string[] | null }>(
  catalog: readonly T[],
): T[] {
  return catalog.filter((item) => item.kind === "plan" && (TV_PASS_REQUIRED || !isTvPassPlan(item)));
}
