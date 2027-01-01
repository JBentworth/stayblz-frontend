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

export function tokenRefreshDelayMs(expiresAt: string, now = Date.now(), skewMs = TOKEN_REFRESH_SKEW_MS): number {
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(expires)) return TOKEN_REFRESH_FALLBACK_MS;
  return Math.max(TOKEN_REFRESH_MIN_MS, expires - now - skewMs);
}

/**
 * Prefer hls.js whenever Media Source Extensions can play the stream.
 * Desktop Chrome reports native HLS as "maybe", but that pipeline fails on this fMP4 feed.
 * Native `video.src` is only for browsers without MSE, such as iOS Safari.
 */
export function hlsPlaybackMode(hlsSupported: boolean, nativeHls: string): "hls" | "native" | "unsupported" {
  if (hlsSupported) return "hls";
  if (nativeHls) return "native";
  return "unsupported";
}

/** True when the playback token is inside the refresh window or already expired. */
export function tokenNeedsRefresh(expiresAt: string, now = Date.now(), skewMs = TOKEN_REFRESH_SKEW_MS): boolean {
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(expires)) return true;
  return expires - now <= skewMs;
}

export const RECONNECT_BASE_MS = 1_000;
export const RECONNECT_MAX_MS = 15_000;
export const RECONNECT_LIMIT = 4;

/** attempt is 1 for the first retry. */
export function reconnectDelayMs(attempt: number, base = RECONNECT_BASE_MS, max = RECONNECT_MAX_MS): number {
  const n = Math.max(1, Math.floor(attempt));
  return Math.min(max, base * 2 ** (n - 1));
}

export function shouldGiveUpReconnect(attempt: number, limit = RECONNECT_LIMIT): boolean {
  return attempt >= limit;
}

export const OFFLINE_MESSAGE = "Camera offline. Check the barn device.";
