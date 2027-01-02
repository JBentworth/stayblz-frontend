const PROXY_HLS = /^\/api\/barns\/[^/]+\/cameras\/[^/]+\/hls\//;

/** True only for same-origin Barn Watch HLS proxy paths. */
export function isBarnWatchProxyUrl(url: string, base = "http://stayblz.local"): boolean {
  try {
    const next = new URL(url, base);
    if (!PROXY_HLS.test(next.pathname)) return false;
    if (/^https?:\/\//i.test(url)) return next.origin === new URL(base).origin;
    return true;
  } catch {
    return false;
  }
}

/** Keep `?t=` on playlist and segment URLs. Relative HLS paths resolve against `base`. */
export function attachPlaybackToken(url: string, token: string, base = "http://stayblz.local"): string {
  if (!token) return url;
  try {
    const next = new URL(url, base);
    if (!isBarnWatchProxyUrl(next.toString(), base)) return url;
    const kept = next.search
      .replace(/^\?/, "")
      .split("&")
      .filter((part) => part && decodeURIComponent(part.split("=")[0] ?? "") !== "t");
    kept.push(`t=${encodeURIComponent(token)}`);
    next.search = kept.join("&");
    if (/^https?:\/\//i.test(url)) return `${next.origin}${next.pathname}${next.search}${next.hash}`;
    return `${next.pathname}${next.search}${next.hash}`;
  } catch {
    const join = url.includes("?") ? "&" : "?";
    return `${url}${join}t=${encodeURIComponent(token)}`;
  }
}

export function hlsPlaylistPath(barnId: string, cameraId: string, playbackPath = "", quality: "sub" | "main" = "sub"): string {
  const given = playbackPath.trim().split("?")[0] ?? "";
  if (given.startsWith("/") && PROXY_HLS.test(given)) return given;
  const base = `/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}/hls`;
  return quality === "main" ? `${base}/main/index.m3u8` : `${base}/index.m3u8`;
}

export function snapshotPath(barnId: string, cameraId: string, given = ""): string {
  const path = given.trim();
  if (path.startsWith("/")) return path.split("?")[0] ?? path;
  return `/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}/snapshot.jpg`;
}

export function formatCountdown(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Refresh this long before `expiresAt`. Tokens last about 10 minutes. */
export const TOKEN_REFRESH_SKEW_MS = 60_000;
export const TOKEN_REFRESH_FALLBACK_MS = 8 * 60_000;
export const TOKEN_REFRESH_MIN_MS = 5_000;
/** Spread scheduled refreshes across this window so tiles opened together do not refresh together. */
export const TOKEN_REFRESH_JITTER_MS = 30_000;

export function tokenRefreshDelayMs(
  expiresAt: string,
  now = Date.now(),
  skewMs = TOKEN_REFRESH_SKEW_MS,
  random: () => number = Math.random,
): number {
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(expires)) {
    return TOKEN_REFRESH_FALLBACK_MS + Math.floor(random() * TOKEN_REFRESH_JITTER_MS);
  }
  const earliest = Math.max(TOKEN_REFRESH_MIN_MS, expires - now - skewMs);
  const latest = Math.max(earliest, expires - now - Math.max(TOKEN_REFRESH_MIN_MS, skewMs - TOKEN_REFRESH_JITTER_MS));
  return Math.round(earliest + random() * (latest - earliest));
}

/** True while the playback token can still authorize the current stream. */
export function tokenStillValid(expiresAt: string, now = Date.now()): boolean {
  const expires = Date.parse(expiresAt);
  return Number.isFinite(expires) && expires > now;
}

/**
 * Prefer hls.js whenever Media Source Extensions or ManagedMediaSource can play the stream.
 * Desktop Chrome reports native HLS as "maybe", but that pipeline fails on this fMP4 feed.
 * iOS Safari with ManagedMediaSource uses hls.js so token refresh can update later requests
 * without resetting `video.src`. Native `video.src` is only for browsers without MSE/MMS.
 */
export function hlsPlaybackMode(
  hlsSupported: boolean,
  nativeHls: string,
  managedMediaSource = false,
): "hls" | "native" | "unsupported" {
  if (hlsSupported || managedMediaSource) return "hls";
  if (nativeHls) return "native";
  return "unsupported";
}

/** Native HLS keeps the current `src` across a healthy token refresh. */
export function nativeTokenRefreshAction(input: { authFailed: boolean }): "keep-src" | "reload-src" {
  return input.authFailed ? "reload-src" : "keep-src";
}

/** True when the playback token is inside the refresh window or already expired. */
export function tokenNeedsRefresh(expiresAt: string, now = Date.now(), skewMs = TOKEN_REFRESH_SKEW_MS): boolean {
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(expires)) return true;
  return expires - now <= skewMs;
}

export const RECONNECT_BASE_MS = 1_000;
export const RECONNECT_MAX_MS = 8_000;
export const RECONNECT_JITTER = 0.25;
/** Reset reconnect backoff only after this much continuous advancing playback. */
export const BACKOFF_RESET_MS = 5_000;

/** attempt is 1 for the first retry. Backoff is 1s, 2s, 4s, then 8s max, with ±25% jitter. */
export function reconnectDelayMs(
  attempt: number,
  random: () => number = Math.random,
  base = RECONNECT_BASE_MS,
  max = RECONNECT_MAX_MS,
  jitter = RECONNECT_JITTER,
): number {
  const n = Math.max(1, Math.floor(attempt));
  const raw = Math.min(max, base * 2 ** (n - 1));
  const spread = (random() * 2 - 1) * jitter;
  return Math.max(1, Math.round(raw * (1 + spread)));
}

export function shouldResetBackoff(advancingSince: number, now: number, holdMs = BACKOFF_RESET_MS): boolean {
  return advancingSince > 0 && now - advancingSince >= holdMs;
}

/** Mint only when there is no token, it is near expiry, or the stream rejected it. */
export function shouldMintPlaybackToken(input: {
  token: string;
  expiresAt: string;
  status?: number;
  now?: number;
}): boolean {
  if (!input.token) return true;
  if (input.status === 401 || input.status === 403) return true;
  return tokenNeedsRefresh(input.expiresAt, input.now);
}

export function shouldGiveUpReconnect(_attempt: number): boolean {
  return false;
}

export const OFFLINE_MESSAGE = "Camera offline. Check the barn device.";
