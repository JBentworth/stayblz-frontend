/** In-flight dedupe + short TTL for Challenge GET reads. */

export const CHALLENGE_GET_TTL_MS = 20_000;

type CacheEntry = { expires: number; value: unknown };
type PendingGet = { promise: Promise<unknown>; refs: number };

const values = new Map<string, CacheEntry>();
const inflight = new Map<string, PendingGet>();
let generation = 0;

function abortError(): DOMException {
  return new DOMException("Aborted", "AbortError");
}

export function readChallengeGetCache<T>(key: string): T | undefined {
  const hit = values.get(key);
  if (!hit) return undefined;
  if (Date.now() > hit.expires) {
    values.delete(key);
    return undefined;
  }
  return hit.value as T;
}

export function writeChallengeGetCache(key: string, value: unknown, ttlMs = CHALLENGE_GET_TTL_MS): void {
  values.set(key, { expires: Date.now() + ttlMs, value });
}

export function clearChallengeGetCache(): void {
  generation += 1;
  values.clear();
}

function waitForSharedGet<T>(pending: Promise<T>, key: string, signal?: AbortSignal): Promise<T> {
  const release = () => {
    const current = inflight.get(key);
    if (!current || current.promise !== pending) return;
    current.refs = Math.max(0, current.refs - 1);
  };
  if (!signal) {
    return pending.finally(release);
  }
  if (signal.aborted) {
    release();
    return Promise.reject(abortError());
  }
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", onAbort);
      release();
    };
    const onAbort = () => {
      finish();
      reject(abortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    pending.then(
      (value) => {
        finish();
        resolve(value);
      },
      (error) => {
        finish();
        reject(error);
      },
    );
  });
}

/** Share one in-flight GET and reuse the answer for a short TTL. Caller abort does not cancel the shared read. */
export function shareChallengeGet<T>(key: string, load: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  const cached = readChallengeGetCache<T>(key);
  if (cached !== undefined) return Promise.resolve(cached);
  let pending = inflight.get(key);
  if (!pending) {
    const started = generation;
    const promise = load()
      .then((value) => {
        if (started === generation) writeChallengeGetCache(key, value);
        return value;
      })
      .finally(() => {
        const current = inflight.get(key);
        if (current?.promise === promise) inflight.delete(key);
      });
    pending = { promise, refs: 0 };
    inflight.set(key, pending);
  }
  pending.refs += 1;
  return waitForSharedGet(pending.promise as Promise<T>, key, signal);
}
