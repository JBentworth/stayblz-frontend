import { fmtTime } from "./appTime";

export const RACING_STALE_MS = 6 * 60 * 60 * 1000;

/** True when the racing timestamp is older than 6 hours. */
export function racingDataIsStale(at: string | null | undefined, now = Date.now()): boolean {
  if (!at) return false;
  const when = Date.parse(at);
  return Number.isFinite(when) && now - when > RACING_STALE_MS;
}

/** "Updated 10:14 PM MT" for a stale dashboard racing stamp. */
export function staleUpdatedLabel(at: string | null | undefined, now = Date.now()): string | null {
  if (!racingDataIsStale(at, now) || !at) return null;
  const time = fmtTime(at, { hour: "numeric", minute: "2-digit" });
  return time ? `Updated ${time} MT` : null;
}
