import { currentQuarterId, isQuarterId } from "./quarter";

const QUARTER_KEY = "stayblz.challenge.mockActiveQuarter";
const EMPTY_KEY = "stayblz.challenge.mockEmptySeason";
const EMPTY_STALLIONS_KEY = "stayblz.challenge.mockEmptyStallions";
const EMPTY_DIVISION_KEY = "stayblz.challenge.mockEmptyDivision";
const POOL_FAIL_KEY = "stayblz.challenge.mockPoolFail";
const POOL_HANG_KEY = "stayblz.challenge.mockPoolHang";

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

/** Playwright can empty one division while the rest of the season still has horses. */
export function mockDivisionIsEmpty(division: string): boolean {
  return readStorage(EMPTY_DIVISION_KEY) === division;
}

/** Mock pool/config failure. Playwright can set this to cover the Bonus Pool error path. */
export function mockPoolShouldFail(): boolean {
  return readStorage(POOL_FAIL_KEY) === "1";
}

/** Mock pool/config hang. Playwright can set this to cover the Bonus Pool timeout path. */
export function mockPoolShouldHang(): boolean {
  return readStorage(POOL_HANG_KEY) === "1";
}
