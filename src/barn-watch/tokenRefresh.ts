import { ApiError } from "../api";
import { reconnectDelayMs, tokenRefreshDelayMs, tokenStillValid } from "./playback";
import { fetchCameraTokenGated, tokenGateCooldownRemainingMs } from "./tokenGate";
import type { CameraToken } from "./types";

export type ScheduledRefreshResult =
  | { action: "refreshed"; token: CameraToken }
  | { action: "retry"; delayMs: number }
  | { action: "recover" };

/** Healthy-tile refresh. A failed refresh keeps the current token until it actually expires. */
export async function runScheduledTokenRefresh(input: {
  barnId: string;
  cameraId: string;
  expiresAt: string;
  signal?: AbortSignal;
  now?: number;
  random?: () => number;
  fetcher?: (barnId: string, cameraId: string, signal?: AbortSignal) => Promise<CameraToken>;
}): Promise<ScheduledRefreshResult> {
  try {
    const token = await fetchCameraTokenGated(input.barnId, input.cameraId, input.signal, input.fetcher);
    return { action: "refreshed", token };
  } catch (error) {
    if (input.signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) {
      return { action: "retry", delayMs: 0 };
    }
    const now = input.now ?? Date.now();
    if (tokenStillValid(input.expiresAt, now)) {
      const retryAfterMs =
        error instanceof ApiError && error.status === 429 && error.retryAfterSeconds > 0
          ? Math.ceil(error.retryAfterSeconds * 1000)
          : 0;
      const delayMs = Math.max(
        tokenGateCooldownRemainingMs(now, input.barnId, input.cameraId),
        retryAfterMs,
        reconnectDelayMs(1, input.random ?? Math.random),
      );
      return { action: "retry", delayMs };
    }
    return { action: "recover" };
  }
}

export function nextRefreshDelayMs(expiresAt: string, now = Date.now(), random: () => number = Math.random): number {
  return tokenRefreshDelayMs(expiresAt, now, undefined, random);
}
