import { attachPlaybackToken, isBarnWatchProxyUrl } from "./playback";

type LoaderContext = { url: string };

function playlistBase(playlistUrl: string, origin: string): string {
  if (!playlistUrl) return origin;
  try {
    return new URL(playlistUrl, origin).toString();
  } catch {
    return origin;
  }
}

function proxyRequestUrl(url: string, token: string, playlistUrl: string, origin: string): string {
  const resolved = new URL(url, playlistBase(playlistUrl, origin)).toString();
  if (!isBarnWatchProxyUrl(resolved, origin)) return resolved;
  return attachPlaybackToken(resolved, token, origin);
}

const RELOAD_SOURCE_DETAILS = new Set([
  "manifestLoadError",
  "manifestLoadTimeOut",
  "manifestParsingError",
  "levelLoadError",
  "levelLoadTimeOut",
]);

/** Fatal playlist failures need a fresh loadSource. startLoad() only resumes fragments. */
export function hlsFatalNetworkRecovery(details: string, hasResponse: boolean): "reload-source" | "start-load" {
  if (!hasResponse || RELOAD_SOURCE_DETAILS.has(details)) return "reload-source";
  return "start-load";
}

/** A dead go2rtc session or a timed-out level playlist needs a new master, not startLoad(). */
export function hlsSessionRestart(details: string, status?: number): boolean {
  if (details === "levelLoadError" || details === "levelLoadTimeOut" || details === "manifestLoadError" || details === "manifestLoadTimeOut") {
    return true;
  }
  return status === 404 || status === 410 || status === 503;
}

export const BARN_WATCH_STALL_MS = 20_000;

/** Live Barn Watch playback. go2rtc HLS holds about 1s (two 0.5s segments), not a 3s cushion. */
export const BARN_WATCH_STARTUP_BUFFER_S = 0.5;
export const BARN_WATCH_STARTUP_WAIT_MS = 2500;

export function hlsLivePlaybackConfig() {
  return {
    enableWorker: false,
    lowLatencyMode: false,
    preferManagedMediaSource: true,
    liveSyncDurationCount: 2,
    maxLiveSyncPlaybackRate: 1.05,
    backBufferLength: 10,
    maxBufferLength: 8,
    fragLoadingTimeOut: 30_000,
    manifestLoadingTimeOut: 20_000,
    levelLoadingTimeOut: 20_000,
    fragLoadingMaxRetry: 6,
    manifestLoadingMaxRetry: 4,
    levelLoadingMaxRetry: 6,
    fragLoadingRetryDelay: 1_000,
    manifestLoadingRetryDelay: 1_000,
    levelLoadingRetryDelay: 1_000,
    fragLoadingMaxRetryTimeout: 8_000,
    manifestLoadingMaxRetryTimeout: 8_000,
    levelLoadingMaxRetryTimeout: 8_000,
  };
}

/** Load policies for a flaky cellular link. Timeouts are longer than desktop defaults. */
export function hlsCellularLoadPolicy() {
  return {
    default: {
      maxTimeToFirstByteMs: 12_000,
      maxLoadTimeMs: 30_000,
      timeoutRetry: { maxNumRetry: 6, retryDelayMs: 500, maxRetryDelayMs: 4_000 },
      errorRetry: { maxNumRetry: 8, retryDelayMs: 500, maxRetryDelayMs: 4_000 },
    },
  };
}

export function bufferedAheadSeconds(buffered: { length: number; end: (index: number) => number }, currentTime: number): number {
  if (!buffered.length) return 0;
  return Math.max(0, buffered.end(buffered.length - 1) - currentTime);
}

/** Keep the playback token on every playlist and segment request. Relative variants resolve against the master playlist. */
export function hlsAuthConfig(getToken: () => string, origin: string, getPlaylistUrl: () => string) {
  return {
    fetchSetup: (context: LoaderContext, initParams: RequestInit) => {
      const url = proxyRequestUrl(context.url, getToken(), getPlaylistUrl(), origin);
      context.url = url;
      return new Request(url, { ...initParams, credentials: "include" });
    },
    // hls.js 1.7 XhrLoader calls xhrSetup(xhr, url, context) before xhr.open.
    // Older typings used two args. Rewrite the URL with xhr.open and ignore context.
    xhrSetup: (xhr: XMLHttpRequest, url: string) => {
      const next = proxyRequestUrl(url, getToken(), getPlaylistUrl(), origin);
      xhr.open("GET", next, true);
      xhr.withCredentials = true;
    },
  };
}
