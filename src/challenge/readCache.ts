/** Short-lived Challenge GET cache with in-flight sharing across components and StrictMode remounts. */

export const CHALLENGE_READ_TTL_MS = 15_000;

type CacheEntry = { expires: number; value: unknown };
type PendingRead = { promise: Promise<unknown> };

const values = new Map<string, CacheEntry>();
const inflight = new Map<string, PendingRead>();
let generation = 0;

export function readChallengeCache<T>(path: string): T | undefined {
  const hit = values.get(path);
  if (!hit) return undefined;
  if (Date.now() > hit.expires) {
    values.delete(path);
    return undefined;
  }
  return hit.value as T;
}

export function writeChallengeCache(path: string, value: unknown): void {
  values.set(path, { expires: Date.now() + CHALLENGE_READ_TTL_MS, value });
}

export function shareChallengeRead<T>(path: string, load: () => Promise<T>, fresh = false): Promise<T> {
  if (!fresh) {
    const cached = readChallengeCache<T>(path);
    if (cached !== undefined) return Promise.resolve(cached);
  }
  let pending = inflight.get(path);
  if (!pending) {
    const started = generation;
    const promise = load()
      .then((value) => {
        if (started === generation) writeChallengeCache(path, value);
        return value;
      })
      .finally(() => {
        const current = inflight.get(path);
        if (current?.promise === promise) inflight.delete(path);
      });
    pending = { promise };
    inflight.set(path, pending);
  }
  return pending.promise as Promise<T>;
}

export function clearChallengeReadCache(): void {
  generation += 1;
  values.clear();
}

export function challengeReadCacheSize(): { values: number; inflight: number } {
  return { values: values.size, inflight: inflight.size };
}
