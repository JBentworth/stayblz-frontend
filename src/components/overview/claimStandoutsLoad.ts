/**
 * Dashboard Claim Game standouts loading rules (SB-088).
 * Cold Claim Game picks can take 10–15s on a fresh server cache (especially after an idle
 * session refresh), so the dashboard widget uses the 20s slow-racing timeout instead of the
 * default 8s cutoff and waits for startup session restoration before issuing Claim Game GETs.
 */
export const CLAIM_STANDOUTS_KEY = "overview-claim-standouts";
export const CLAIM_STANDOUTS_TIMEOUT_MS = 20_000;

export function claimStandoutsLoadKey(restoring: boolean): string {
  return restoring ? "" : CLAIM_STANDOUTS_KEY;
}

export function showClaimStandoutsLoading(
  restoring: boolean,
  loading: boolean,
  hasData: boolean,
  hasError: boolean,
): boolean {
  return !hasData && (restoring || loading || !hasError);
}
