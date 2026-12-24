/** App-shell cache name in public/sw.js. The production build appends the commit id. */
export const SW_SHELL_VERSION = "stayblz-v14";

const VERSION_LINE = `const VERSION = "${SW_SHELL_VERSION}"`;

/** Keep the stamped id inside a JS string and a cache name. */
export function safeBuildId(build: string): string {
  const cleaned = build.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 40);
  return cleaned || "local";
}

export function stampedServiceWorkerVersion(build: string): string {
  return `${SW_SHELL_VERSION}-${safeBuildId(build)}`;
}

/** Stamp dist/sw.js so each deploy changes the worker file and its cache name. */
export function stampServiceWorkerVersion(source: string, build: string): string {
  if (!source.includes(VERSION_LINE)) {
    throw new Error("service worker version stamp missing");
  }
  return source.replace(VERSION_LINE, `const VERSION = "${stampedServiceWorkerVersion(build)}"`);
}

/** Build id from a stamped worker, or null when the file is unstamped or unreadable. */
export function buildIdFromServiceWorker(source: string): string | null {
  const match = source.match(new RegExp(`const VERSION = "${SW_SHELL_VERSION}-([^"]+)"`));
  const id = match?.[1] ?? "";
  return id && safeBuildId(id) === id ? id : null;
}
