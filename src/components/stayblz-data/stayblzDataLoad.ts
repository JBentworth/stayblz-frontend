/**
 * Unified timeout budgets, startup-restore deferral, and default prefetch helpers
 * for /stayblz-data (SB-093). Kept pure so unit tests can verify every branch.
 */
import { MEETINGS_TIMEOUT_MS } from "../load/useTimedLoad";

/** Status probe must stay short so it never stalls the page or triggers "Still loading…". */
export const STAYBLZ_DATA_STATUS_TIMEOUT_MS = 8_000;
/** Max wait for /api/features before MeetingsView proceeds with the default 7-day window. */
export const STAYBLZ_DATA_FEATURE_WAIT_MS = 2_500;
/** Show an immediate Retry button if meetings haven't painted after this long. */
export const STAYBLZ_DATA_SLOW_RETRY_MS = 6_000;
/** Bounded timeout for Horses / Stats paged lists so skeletons never hang for 45s. */
export const STAYBLZ_DATA_LIST_TIMEOUT_MS = 15_000;
/** Unified detail dialog timeout (Race, Jockey/Trainer, Runner, Track Bias). */
export const STAYBLZ_DATA_DETAIL_TIMEOUT_MS = 15_000;
/** Re-export meetings timeout for single-source consistency across /stayblz-data. */
export const STAYBLZ_DATA_MEETINGS_TIMEOUT_MS = MEETINGS_TIMEOUT_MS;
/** Fresh /stayblz-data loads stop waiting and offer Retry after this long. */
export const STAYBLZ_DATA_PAGE_TIMEOUT_MS = 15_000;

const DEFAULT_CODES = "gallops,harness,greyhounds";
const DEFAULT_ZONES = "America/New_York,America/Los_Angeles";
const DEFAULT_COUNTRIES = "us,ca";

function shiftIsoDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/**
 * Cache key for MeetingsView's useTimedLoad. Returns "" while auth session restore is in flight
 * or while /api/features is still inside its short bounded wait window.
 */
export function meetingsLoadKey(
  query: string,
  restoring: boolean,
  featuresReady: boolean,
  featuresFallbackReady: boolean,
): string {
  if (restoring) return "";
  if (!featuresReady && !featuresFallbackReady) return "";
  return `meetings:${query}`;
}

/**
 * True while MeetingsView is waiting on startup restore, the bounded feature gate, or the
 * pre-effect frame before useTimedLoad starts fetching (prevents flashing an error before load).
 */
export function showMeetingsLoading(
  restoring: boolean,
  featuresReady: boolean,
  featuresFallbackReady: boolean,
  loading: boolean,
  hasData: boolean,
  hasError: boolean,
): boolean {
  if (hasData) return false;
  if (restoring) return true;
  if (!featuresReady && !featuresFallbackReady) return true;
  if (hasError) return false;
  return loading || (!hasData && !hasError);
}

/**
 * Default /api/stayblz-data/formfav/meetings URL matching MeetingsView's initial query
 * so route prefetching shares the exact same in-flight GET in apiGetCache.
 */
export function buildDefaultMeetingsPrefetchPath(today: string, entriesAhead: boolean): string {
  const spanDays = entriesAhead ? 28 : 6;
  const to = shiftIsoDate(today, spanDays);
  const qs = new URLSearchParams({
    from: today,
    to,
    race_codes: DEFAULT_CODES,
    timezones: DEFAULT_ZONES,
    countries: DEFAULT_COUNTRIES,
  });
  return `/api/stayblz-data/formfav/meetings?${qs.toString()}`;
}
