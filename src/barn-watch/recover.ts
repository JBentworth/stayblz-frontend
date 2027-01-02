import { cameraBadge } from "./parse";
import type { BarnCamera } from "./types";

/** No advancing frames for this long starts recovery and may show Reconnecting. */
export const BARN_WATCH_PROGRESS_STALL_MS = 9_000;
/** After this long without advancing frames, a tiny buffering dot may appear. */
export const BARN_WATCH_BUFFER_DOT_MS = 2_000;
/** After this long without advancing frames, the chip may say Buffering. The LIVE pill stays until then. */
export const BARN_WATCH_FROZEN_CHIP_MS = 5_000;
/** After this long without frames, show Feed interrupted. Recovery keeps going. */
export const BARN_WATCH_INTERRUPT_MS = 60_000;

export type PlaybackHealth = "idle" | "live" | "buffering" | "reconnecting" | "interrupted";

export type RecoveryAction = "wait" | "soft-recover" | "rebuild";

export function httpStatusNeedsRecovery(status?: number): boolean {
  if (!status) return false;
  if (status === 429) return false;
  return status === 401 || status === 403 || status === 404 || status >= 500;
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
  if (input.details === "bufferStalledError") return false;
  if (input.status === 429) return false;
  if (httpStatusNeedsRecovery(input.status)) return true;
  if (input.fatal) return true;
  return false;
}

export function playbackHasStalled(lastAdvanceAt: number, now: number, stallMs = BARN_WATCH_PROGRESS_STALL_MS): boolean {
  return now - lastAdvanceAt >= stallMs;
}

export function framesAreFrozen(lastAdvanceAt: number, now: number, frozenMs = BARN_WATCH_FROZEN_CHIP_MS): boolean {
  return lastAdvanceAt > 0 && now - lastAdvanceAt >= frozenMs;
}

export function showBufferingDot(frozenMs: number): boolean {
  return frozenMs >= BARN_WATCH_BUFFER_DOT_MS && frozenMs < BARN_WATCH_FROZEN_CHIP_MS;
}

/** Short stalls keep the LIVE pill. Reconnecting is only for a sustained freeze or a rebuild. */
export function stallDisplayHealth(input: {
  frozenMs: number;
  rebuilding: boolean;
  interrupted: boolean;
  live: boolean;
}): PlaybackHealth {
  if (input.interrupted) return "interrupted";
  if (input.rebuilding || input.frozenMs >= BARN_WATCH_PROGRESS_STALL_MS) return "reconnecting";
  if (input.frozenMs >= BARN_WATCH_FROZEN_CHIP_MS) return "buffering";
  if (input.live) return "live";
  return "idle";
}

export function feedInterrupted(downSince: number, now: number, limitMs = BARN_WATCH_INTERRUPT_MS): boolean {
  return downSince > 0 && now - downSince >= limitMs;
}

/** Restart after online or a tab return only when playback is actually stalled. */
export function shouldRestartAfterResume(input: {
  lastAdvanceAt: number;
  now: number;
  advancing: boolean;
  stalled?: boolean;
}): boolean {
  if (input.advancing) return false;
  if (input.stalled) return true;
  return playbackHasStalled(input.lastAdvanceAt, input.now);
}

/** Time spent in a hidden tab does not count as a playback stall. */
export function resumeClockAfterHidden(now: number): number {
  return now;
}

/** Watchdog stall age uses the shared last-advance clock, including a tab-return reset. */
export function stallAgeMs(lastAdvanceAt: number, now: number): number {
  return Math.max(0, now - lastAdvanceAt);
}

/**
 * After no progress, try recoverMediaError and a live-edge jump before destroying the player.
 * A rebuild happens only after that soft recovery has already been tried.
 */
export function nextRecoveryAction(input: {
  stalledMs: number;
  stallMs?: number;
  softRecoverTried: boolean;
  rebuilding: boolean;
}): RecoveryAction {
  if (input.rebuilding) return "wait";
  if (input.stalledMs < (input.stallMs ?? BARN_WATCH_PROGRESS_STALL_MS)) return "wait";
  if (!input.softRecoverTried) return "soft-recover";
  return "rebuild";
}

export function liveEdgeSeekTarget(liveSyncPosition: number | null | undefined): number | null {
  if (typeof liveSyncPosition !== "number" || !Number.isFinite(liveSyncPosition) || liveSyncPosition < 0) return null;
  return liveSyncPosition;
}

/** Status chip: last frame stays visible. Short stalls show no chip. Reconnecting waits for 9s or a rebuild. */
export function playerStatusChip(input: {
  health: PlaybackHealth;
  rebuilding: boolean;
  frozenMs: number;
  interrupted: boolean;
  connecting: boolean;
}): string | null {
  if (input.interrupted || input.health === "interrupted") return "Feed interrupted";
  if (input.rebuilding || input.frozenMs >= BARN_WATCH_PROGRESS_STALL_MS) return "Reconnecting…";
  if (input.frozenMs >= BARN_WATCH_FROZEN_CHIP_MS) return "Buffering…";
  if (input.connecting) return "Connecting to the camera…";
  return null;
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
  if (health === "buffering") return "Buffering…";
  if (health === "reconnecting") return "Reconnecting…";
  return "Reconnecting…";
}

export function badgeClass(label: string): string {
  if (label === "LIVE") return "is-live";
  if (label === "TEST FEED") return "is-test";
  if (label === "Offline" || label === "Feed interrupted" || label === "Interrupted") return "is-offline";
  if (label === "Tap to view" || label === "Thumbnail") return "is-idle";
  return "is-reconnect";
}

/** Off-screen, thumbnail, or not-yet-started tiles are idle, not a reconnect failure. */
export function tileIdleLabel(input: {
  offscreen: boolean;
  waitingToPlay: boolean;
  thumbnails?: boolean;
  snapshotShowing?: boolean;
}): string | null {
  if (input.offscreen || input.waitingToPlay) return "Tap to view";
  if (input.thumbnails) return input.snapshotShowing ? "Thumbnail" : "Tap to view";
  return null;
}

/** Tile badge follows the player. Short stalls stay LIVE. Idle tiles say Tap to view. */
export function tileStatusBadge(
  camera: Pick<BarnCamera, "status" | "isTest">,
  input: { stream: boolean; health: PlaybackHealth; idleLabel: string | null },
): string {
  if (input.stream) return playbackBadge(camera, input.health);
  if (input.idleLabel) return input.idleLabel;
  return cameraBadge(camera) === "LIVE" ? "Tap to view" : cameraBadge(camera);
}
