import { api } from "../api";
import { broadcastsFromStatus, type LiveBroadcast } from "./liveMatch";

export * from "./liveMatch";

/** How long a live-status answer is reused so Overview and Entries do not wait on Stayblz TV. */
export const LIVE_TV_TTL_MS = 60_000;
const LIVE_TV_TIMEOUT_MS = 8_000;

const listeners = new Set<() => void>();
let held: { at: number; broadcasts: LiveBroadcast[] } | null = null;
let pending: Promise<LiveBroadcast[]> | null = null;

export function peekLiveBroadcasts(): LiveBroadcast[] {
  return held?.broadcasts ?? [];
}

function notify() {
  for (const listener of listeners) listener();
}

export function subscribeLiveBroadcasts(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Fetch currently live Stayblz TV broadcasts. Failures keep the last good list, or an empty list. */
export function loadLiveBroadcasts(opts?: { force?: boolean }): Promise<LiveBroadcast[]> {
  if (!opts?.force && held && Date.now() - held.at < LIVE_TV_TTL_MS) return Promise.resolve(held.broadcasts);
  if (pending) return pending;
  pending = api
    .get<unknown>("/api/tv/status", { timeoutMs: LIVE_TV_TIMEOUT_MS, background: true })
    .then((body) => {
      held = { at: Date.now(), broadcasts: broadcastsFromStatus(body) };
      notify();
      return held.broadcasts;
    })
    .catch(() => {
      notify();
      return held?.broadcasts ?? [];
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}
