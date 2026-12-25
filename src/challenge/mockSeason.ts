import { currentQuarterId, isQuarterId } from "./quarter";

const QUARTER_KEY = "stayblz.challenge.mockActiveQuarter";
const EMPTY_KEY = "stayblz.challenge.mockEmptySeason";
const EMPTY_STALLIONS_KEY = "stayblz.challenge.mockEmptyStallions";
const EMPTY_DIVISION_KEY = "stayblz.challenge.mockEmptyDivision";
const DELAY_KEY = "stayblz.challenge.mockDelayMs";
const SPLIT_KEY = "stayblz.challenge.mockPoolSplit";

function readStorage(key: string): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Mock season quarter. Playwright can override with localStorage for 2027 coverage. */
export function mockActiveQuarter(now = new Date()): string {
  const override = readStorage(QUARTER_KEY)?.trim() ?? "";
  return isQuarterId(override) ? override : currentQuarterId(now);
}

/** Mock empty live season. Playwright can set this to cover the Horses empty state. */
export function mockSeasonIsEmpty(): boolean {
  return readStorage(EMPTY_KEY) === "1";
}

/** Mock pre-enrollment stallion book. Playwright can set this to cover the empty-sire path. */
export function mockStallionsAreEmpty(): boolean {
  return readStorage(EMPTY_STALLIONS_KEY) === "1";
}

/** Mock one empty division while the rest of the season still has horses. */
export function mockEmptyDivision(): string {
  return readStorage(EMPTY_DIVISION_KEY)?.trim() ?? "";
}

/** Optional mock latency so Playwright can assert the loading skeleton. */
export function mockChallengeDelayMs(): number {
  const raw = Number(readStorage(DELAY_KEY) ?? "");
  return Number.isFinite(raw) && raw > 0 ? Math.min(5_000, raw) : 0;
}

export async function waitForMockChallenge(): Promise<void> {
  const delay = mockChallengeDelayMs();
  if (!delay) return;
  await new Promise((resolve) => setTimeout(resolve, delay));
}

/** Optional mock split override, e.g. `70/30`, so loading tests can prove the live value. */
export function mockPoolSplitOverride(): { pursePoolSplit: number; adminReserveSplit: number } | null {
  const raw = readStorage(SPLIT_KEY)?.trim() ?? "";
  const match = /^(\d{1,3})\s*\/\s*(\d{1,3})$/.exec(raw);
  if (!match) return null;
  const pursePoolSplit = Number(match[1]);
  const adminReserveSplit = Number(match[2]);
  if (!Number.isFinite(pursePoolSplit) || !Number.isFinite(adminReserveSplit)) return null;
  return { pursePoolSplit, adminReserveSplit };
}
