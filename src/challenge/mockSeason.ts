import { currentQuarterId, isQuarterId } from "./quarter";

const QUARTER_KEY = "stayblz.challenge.mockActiveQuarter";
const EMPTY_KEY = "stayblz.challenge.mockEmptySeason";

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
