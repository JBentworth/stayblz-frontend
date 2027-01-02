export type StoredUnreadCounts = { personal: number; requests: number; team: number };

const KEY = "stayblz.unread.counts";
const EMPTY: StoredUnreadCounts = { personal: 0, requests: 0, team: 0 };

function valid(value: unknown): value is StoredUnreadCounts {
  if (!value || typeof value !== "object") return false;
  const row = value as StoredUnreadCounts;
  return [row.personal, row.requests, row.team].every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0);
}

/** Last known Messages badge counts. A failed poll must not wipe these. */
export function readUnreadCountsMemory(): StoredUnreadCounts {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as unknown;
    return valid(parsed) ? parsed : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function writeUnreadCountsMemory(counts: StoredUnreadCounts): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(counts));
  } catch {
    /* Private mode can refuse storage; the in-memory badge still holds. */
  }
}

export function clearUnreadCountsMemory(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
