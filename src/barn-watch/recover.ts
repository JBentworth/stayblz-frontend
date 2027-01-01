import { cameraBadge } from "./parse";
import type { BarnCamera } from "./types";

/** No advancing frames for this long counts as a stall. */
export const BARN_WATCH_PROGRESS_STALL_MS = 10_000;
/** Repeated hls.js buffer stalls before a full reload. */
export const BARN_WATCH_STALL_REPEAT = 3;
/** After this long without frames, show Feed interrupted. Recovery keeps going. */
export const BARN_WATCH_INTERRUPT_MS = 60_000;

export type PlaybackHealth = "idle" | "live" | "reconnecting" | "interrupted";

export function httpStatusNeedsRecovery(status?: number): boolean {
  if (!status) return false;
  return status === 401 || status === 403 || status === 404 || status === 429 || status >= 500;
}

export function retryAfterSecondsFromHls(data: {
  loader?: { getResponseHeader?: (name: string) => string | null };
  networkDetails?: unknown;
}): number {
  const fromLoader = data.loader?.getResponseHeader?.("Retry-After") ?? "";
  const details = data.networkDetails;
  const fromNetwork =
    details && typeof details === "object" && "getResponseHeader" in details && typeof details.getResponseHeader === "function"
      ? String((details as { getResponseHeader: (name: string) => string | null }).getResponseHeader("Retry-After") ?? "")
      : "";
  const raw = fromLoader || fromNetwork;
  if (!raw) return 0;
  if (/^\d+$/.test(raw.trim())) return Number(raw.trim());
  const when = Date.parse(raw);
  if (!Number.isFinite(when)) return 0;
  return Math.max(0, (when - Date.now()) / 1000);
}

export function hlsErrorNeedsRecovery(input: {
  fatal: boolean;
  details: string;
  status?: number;
  stallCount: number;
}): boolean {
  if (httpStatusNeedsRecovery(input.status)) return true;
  if (input.fatal) return true;
  return input.details === "bufferStalledError" && input.stallCount >= BARN_WATCH_STALL_REPEAT;
}

export function playbackHasStalled(lastAdvanceAt: number, now: number, stallMs = BARN_WATCH_PROGRESS_STALL_MS): boolean {
  return now - lastAdvanceAt >= stallMs;
}

export function feedInterrupted(downSince: number, now: number, limitMs = BARN_WATCH_INTERRUPT_MS): boolean {
  return downSince > 0 && now - downSince >= limitMs;
}

/** LIVE is honest only while this camera is marked live and frames are advancing. */
export function playbackBadge(
  camera: Pick<BarnCamera, "status" | "isTest">,
  health: PlaybackHealth,
): string {
  const source = cameraBadge(camera);
  if (source !== "LIVE") return source;
  if (health === "live") return "LIVE";
  if (health === "interrupted") return "Feed interrupted";
  if (health === "reconnecting") return "Reconnecting…";
  return "Reconnecting…";
}

export function badgeClass(label: string): string {
  if (label === "LIVE") return "is-live";
  if (label === "TEST FEED") return "is-test";
  if (label === "Offline" || label === "Feed interrupted") return "is-offline";
  if (label === "Tap to view") return "is-idle";
  return "is-reconnect";
}

/** Off-screen tiles that have not started are idle, not a reconnect failure. */
export function tileIdleLabel(input: { offscreen: boolean; waitingToPlay: boolean }): string | null {
  if (input.offscreen) return "Tap to view";
  if (input.waitingToPlay) return "Tap to view";
  return null;
}
