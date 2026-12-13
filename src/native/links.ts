/** Turn a notification or app link into an in-app path. Anything else is ignored. */
export function appPathFromLink(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("//")) return null;
  if (trimmed.startsWith("/")) return trimmed;
  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    if (url.protocol === "stayblz:") {
      const rest = `${url.pathname}${url.search}${url.hash}`;
      if (!host || host === "app") return rest.startsWith("/") ? rest : `/${rest}`;
      return `/${host}${rest.startsWith("/") ? rest : `/${rest}`}`;
    }
    if (host !== "stayblz-app.com" && host !== "www.stayblz-app.com") return null;
    const path = `${url.pathname}${url.search}${url.hash}`;
    return path.startsWith("/") ? path : `/${path}`;
  } catch {
    return null;
  }
}
