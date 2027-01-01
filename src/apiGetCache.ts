import { onAccountChange } from "./accountMemory";

/** Brief TTL so remounts and duplicate effects share one GET without serving stale user data. */
export const GET_CACHE_TTL_MS = 5_000;
/** Claim Game and Stayblz AI status change rarely; one shared read covers the signed-in shell. */
export const STATUS_CACHE_TTL_MS = 60_000;
/** Dashboard widgets reuse the last good answer when the person comes back to Overview. */
export const DASHBOARD_CACHE_TTL_MS = 60_000;

const SHELL_STATUS_PREFIXES = [
  "/api/claim-game/status",
  "/api/ai/status",
  "/api/ai/assistant/reminders",
  "/api/ai/assistant/proactive",
  "/api/features",
  "/api/tv/status",
  "/api/notifications/settings",
  "/api/notifications/alerts",
  "/api/community/me",
  "/api/community/horse-invites",
  "/api/updates",
  "/api/workspaces",
];

const SHELL_STORE_PREFIX = "stayblz.shell.";
/** Session copies older than this are ignored; memory TTL still applies inside one page. */
export const SHELL_SESSION_TTL_MS = 5 * 60_000;

const DASHBOARD_PREFIXES = [
  "/api/stayblz-data/formfav/status",
  "/api/stayblz-data/formfav/overview",
  "/api/my-racing/race-watch",
  "/api/my-racing/summary",
  "/api/dashboard/growth",
  "/api/public/racing-overview",
  "/api/nominations/my-schedule",
  "/api/racing/published/workouts",
  "/api/claim-game/picks",
  "/api/claim-game/watchlist",
  "/api/claim-game/board",
];

const PENDING_STATES = new Set(["pending", "resolving", "working", "queued", "background", "building", "generating"]);

type CacheEntry = { expires: number; value: unknown };
type PendingGet = { promise: Promise<unknown>; abort: AbortController; refs: number };

const values = new Map<string, CacheEntry>();
const inflight = new Map<string, PendingGet>();
let generation = 0;

export function getCacheTtlMs(path: string): number {
  if (SHELL_STATUS_PREFIXES.some((prefix) => path.startsWith(prefix))) return STATUS_CACHE_TTL_MS;
  if (DASHBOARD_PREFIXES.some((prefix) => path.startsWith(prefix))) return DASHBOARD_CACHE_TTL_MS;
  return GET_CACHE_TTL_MS;
}

export function shouldCacheGet(path: string): boolean {
  return !path.startsWith("/api/auth/");
}

function profileIsRefreshing(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const bag = value as Record<string, unknown>;
  if (bag.profileRefreshing === true || bag.profile_refreshing === true) return true;
  const profile = bag.profile;
  if (profile && typeof profile === "object" && (profile as Record<string, unknown>).refreshing === true) return true;
  return false;
}

/** Polling answers such as `{ status: "building" }` must not be reused by the next poll. */
export function isTransientGetValue(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const bag = value as Record<string, unknown>;
  const status = String(bag.status ?? bag.state ?? "").toLowerCase();
  if (PENDING_STATES.has(status)) return true;
  if (bag.historyRefreshing === true || bag.building === true) return true;
  if (profileIsRefreshing(bag)) return true;
  return profileIsRefreshing(bag.horse);
}

export function apiGetCacheKey(path: string, headers?: Record<string, string>): string {
  const stable = headers?.["X-Stayblz-Stable"] ?? headers?.["x-stayblz-stable"] ?? "";
  return `${path}::${stable}`;
}

function isShellStatusPath(path: string): boolean {
  return SHELL_STATUS_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function readShellSession<T>(key: string): T | undefined {
  if (typeof sessionStorage === "undefined") return undefined;
  try {
    const raw = sessionStorage.getItem(SHELL_STORE_PREFIX + key);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { at?: number; value?: unknown };
    if (!parsed || typeof parsed.at !== "number" || Date.now() - parsed.at > SHELL_SESSION_TTL_MS) {
      sessionStorage.removeItem(SHELL_STORE_PREFIX + key);
      return undefined;
    }
    return parsed.value as T;
  } catch {
    return undefined;
  }
}

/** Last cached GET body for this path, if the TTL has not expired. */
export function peekApiGet<T>(path: string, headers?: Record<string, string>): T | undefined {
  return readApiGetCache<T>(apiGetCacheKey(path, headers));
}

function writeShellSession(key: string, path: string, value: unknown): void {
  if (!isShellStatusPath(path) || typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(SHELL_STORE_PREFIX + key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    /* Session copies are optional across reloads. */
  }
}

function clearShellSession(): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(SHELL_STORE_PREFIX)) sessionStorage.removeItem(key);
    }
  } catch {
    /* Ignore a blocked store. */
  }
}

export function readApiGetCache<T>(key: string): T | undefined {
  const hit = values.get(key);
  if (hit) {
    if (Date.now() > hit.expires) values.delete(key);
    else return hit.value as T;
  }
  return undefined;
}

export function writeApiGetCache(key: string, path: string, value: unknown): void {
  if (isTransientGetValue(value)) return;
  values.set(key, { expires: Date.now() + getCacheTtlMs(path), value });
  writeShellSession(key, path, value);
}

export function shareApiGet<T>(key: string, path: string, load: (signal: AbortSignal) => Promise<T>): { promise: Promise<T>; abort: AbortSignal } {
  const cached = readApiGetCache<T>(key);
  if (cached !== undefined) {
    return { promise: Promise.resolve(cached), abort: new AbortController().signal };
  }
  if (isShellStatusPath(path)) {
    const stored = readShellSession<T>(key);
    if (stored !== undefined) {
      values.set(key, { expires: Date.now() + getCacheTtlMs(path), value: stored });
      revalidateShellGet(key, path, load);
      return { promise: Promise.resolve(stored), abort: new AbortController().signal };
    }
  }
  let pending = inflight.get(key);
  if (pending?.abort.signal.aborted) {
    inflight.delete(key);
    pending = undefined;
  }
  if (!pending) {
    const abort = new AbortController();
    const started = generation;
    const promise = load(abort.signal)
      .then((value) => {
        if (started === generation) writeApiGetCache(key, path, value);
        return value;
      })
      .finally(() => {
        const current = inflight.get(key);
        if (current?.promise === promise) inflight.delete(key);
      });
    pending = { promise, abort, refs: 0 };
    inflight.set(key, pending);
  }
  pending.refs += 1;
  return { promise: pending.promise as Promise<T>, abort: pending.abort.signal };
}

function revalidateShellGet<T>(key: string, path: string, load: (signal: AbortSignal) => Promise<T>): void {
  if (inflight.has(key)) return;
  const abort = new AbortController();
  const started = generation;
  const promise = load(abort.signal)
    .then((value) => {
      if (started === generation) writeApiGetCache(key, path, value);
      return value;
    })
    .catch(() => undefined)
    .finally(() => {
      const current = inflight.get(key);
      if (current?.promise === promise) inflight.delete(key);
    });
  inflight.set(key, { promise, abort, refs: 1 });
}

/** Drop one waiter. When every waiter has left, abort the shared GET so timeouts still cancel. */
export function releaseApiGet(key: string, aborted: boolean): void {
  const pending = inflight.get(key);
  if (!pending) return;
  pending.refs = Math.max(0, pending.refs - 1);
  if (aborted && pending.refs === 0) {
    // React StrictMode remounts in the same turn. Wait a tick so that remount can rejoin.
    queueMicrotask(() => {
      const current = inflight.get(key);
      if (current !== pending || current.refs > 0) return;
      inflight.delete(key);
      current.abort.abort();
    });
  }
}

/** Drop every cached GET. Call on logout, workspace switch, and after mutations. */
export function clearApiGetCache(): void {
  generation += 1;
  values.clear();
  clearShellSession();
}

onAccountChange(clearApiGetCache);
