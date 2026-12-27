/**
 * public/boot.js can start a shared horse page's share, race history, and claim value reads
 * while the app files are still downloading. The first matching GET reuses that answer.
 */
type PrimedHorseReads = Record<string, Promise<unknown>>;

function holder() {
  return window as unknown as { __stayblzHorsePage?: PrimedHorseReads };
}

export function isPrimedHorsePath(path: string): boolean {
  return (
    /^\/api\/public\/horses\/[^/]+\/(share|claim-value)$/.test(path) ||
    path.startsWith("/api/public/racing-horses/history?")
  );
}

export function takePrimedHorseGet(path: string): Promise<unknown> | null {
  if (typeof window === "undefined" || !isPrimedHorsePath(path)) return null;
  const bag = holder().__stayblzHorsePage;
  if (!bag || !Object.prototype.hasOwnProperty.call(bag, path)) return null;
  const pending = bag[path];
  delete bag[path];
  return pending.then((body) => (body == null ? Promise.reject(new Error("primed horse read missed")) : body));
}
