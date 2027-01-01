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
