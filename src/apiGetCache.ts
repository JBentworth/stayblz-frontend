import { onAccountChange } from "./accountMemory";

/** Brief TTL so remounts and duplicate effects share one GET without serving stale user data. */
export const GET_CACHE_TTL_MS = 5_000;
/** Claim Game and Stayblz AI status change rarely; one shared read covers the signed-in shell. */
export const STATUS_CACHE_TTL_MS = 60_000;

type CacheEntry = { expires: number; value: unknown };

const values = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

export function getCacheTtlMs(path: string): number {
  if (path.startsWith("/api/claim-game/status") || path.startsWith("/api/ai/status")) return STATUS_CACHE_TTL_MS;
  return GET_CACHE_TTL_MS;
}

export function shouldCacheGet(path: string): boolean {
  return !path.startsWith("/api/auth/");
}

export function apiGetCacheKey(path: string, headers?: Record<string, string>): string {
  const stable = headers?.["X-Stayblz-Stable"] ?? headers?.["x-stayblz-stable"] ?? "";
  return `${path}::${stable}`;
}

export function readApiGetCache<T>(key: string): T | undefined {
  const hit = values.get(key);
  if (!hit) return undefined;
  if (Date.now() > hit.expires) {
    values.delete(key);
    return undefined;
  }
  return hit.value as T;
}

export function writeApiGetCache(key: string, path: string, value: unknown): void {
  values.set(key, { expires: Date.now() + getCacheTtlMs(path), value });
}

export function shareApiGet<T>(key: string, path: string, load: () => Promise<T>): Promise<T> {
  const cached = readApiGetCache<T>(key);
  if (cached !== undefined) return Promise.resolve(cached);
  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) return pending;
  const next = load()
    .then((value) => {
      writeApiGetCache(key, path, value);
      return value;
    })
    .finally(() => {
      if (inflight.get(key) === next) inflight.delete(key);
    });
  inflight.set(key, next);
  return next;
}

/** Drop every cached GET. Call on logout, workspace switch, and after mutations. */
export function clearApiGetCache(): void {
  values.clear();
  inflight.clear();
}

onAccountChange(clearApiGetCache);
