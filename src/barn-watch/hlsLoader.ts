import { attachPlaybackToken, isBarnWatchProxyUrl } from "./playback";

type LoaderContext = { url: string };

function proxyRequestUrl(url: string, token: string, playlistUrl: string, origin: string): string {
  const resolved = new URL(url, playlistUrl || origin).toString();
  if (!isBarnWatchProxyUrl(resolved, origin)) return resolved;
  return attachPlaybackToken(resolved, token, origin);
}

/** Keep the playback token on every playlist and segment request. Relative variants resolve against the master playlist. */
export function hlsAuthConfig(getToken: () => string, origin: string, getPlaylistUrl: () => string) {
  return {
    fetchSetup: (context: LoaderContext, initParams: RequestInit) => {
      const url = proxyRequestUrl(context.url, getToken(), getPlaylistUrl(), origin);
      context.url = url;
      return new Request(url, { ...initParams, credentials: "include" });
    },
    xhrSetup: (xhr: XMLHttpRequest, url: string, context: LoaderContext) => {
      const next = proxyRequestUrl(url || context.url, getToken(), getPlaylistUrl(), origin);
      context.url = next;
      xhr.withCredentials = true;
    },
  };
}
