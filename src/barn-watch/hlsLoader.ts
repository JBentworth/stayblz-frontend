import { attachPlaybackToken } from "./playback";

type LoaderContext = { url: string };

/** Keep the playback token on every playlist and segment request. */
export function hlsAuthConfig(getToken: () => string, base: string) {
  return {
    fetchSetup: (context: LoaderContext, initParams: RequestInit) => {
      const url = attachPlaybackToken(context.url, getToken(), base);
      context.url = url;
      return new Request(url, { ...initParams, credentials: "include" });
    },
    xhrSetup: (xhr: XMLHttpRequest, _url: string, context: LoaderContext) => {
      context.url = attachPlaybackToken(context.url, getToken(), base);
      xhr.withCredentials = true;
    },
  };
}
