import { ApiError } from "../api";
import { requestCameraToken } from "./api";
import type { CameraToken } from "./types";

export const TOKEN_RATE_LIMIT_FALLBACK_MS = 30_000;
/** Stay under the token endpoint's 30 requests per minute per user. */
export const TOKEN_FETCH_BUDGET = 20;
export const TOKEN_FETCH_WINDOW_MS = 60_000;

type TokenFetcher = (barnId: string, cameraId: string, signal?: AbortSignal) => Promise<CameraToken>;

let cooldownUntil = 0;
let chain: Promise<void> = Promise.resolve();
const inflight = new Map<string, Promise<CameraToken>>();
const fetchTimes: number[] = [];

export function resetTokenFetchGate(now = 0): void {
  cooldownUntil = now;
  chain = Promise.resolve();
  inflight.clear();
  fetchTimes.length = 0;
}

function pruneFetchTimes(now: number): void {
  while (fetchTimes.length && now - fetchTimes[0]! >= TOKEN_FETCH_WINDOW_MS) fetchTimes.shift();
}

export function tokenFetchBudgetWaitMs(now = Date.now()): number {
  pruneFetchTimes(now);
  if (fetchTimes.length < TOKEN_FETCH_BUDGET) return 0;
  return Math.max(0, TOKEN_FETCH_WINDOW_MS - (now - fetchTimes[0]!));
}

export function tokenFetchesInWindow(now = Date.now()): number {
  pruneFetchTimes(now);
  return fetchTimes.length;
}

export function tokenGateCooldownRemainingMs(now = Date.now()): number {
  return Math.max(0, cooldownUntil - now);
}

/** Honor Retry-After when present; otherwise wait at least 30s. Shared by every tile. */
export function noteTokenRateLimit(retryAfterSeconds = 0, now = Date.now()): number {
  const waitMs = retryAfterSeconds > 0 ? Math.ceil(retryAfterSeconds * 1000) : TOKEN_RATE_LIMIT_FALLBACK_MS;
  cooldownUntil = Math.max(cooldownUntil, now + waitMs);
  return tokenGateCooldownRemainingMs(now);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function fetchCameraTokenGated(
  barnId: string,
  cameraId: string,
  signal?: AbortSignal,
  fetcher: TokenFetcher = requestCameraToken,
): Promise<CameraToken> {
  const key = `${barnId}:${cameraId}`;
  const pending = inflight.get(key);
  if (pending && !signal?.aborted) return pending;

  const run = chain.then(async () => {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const wait = Math.max(tokenGateCooldownRemainingMs(), tokenFetchBudgetWaitMs());
    if (wait > 0) await sleep(wait, signal);
    const budgetWait = tokenFetchBudgetWaitMs();
    if (budgetWait > 0) await sleep(budgetWait, signal);
    fetchTimes.push(Date.now());
    try {
      return await fetcher(barnId, cameraId, signal);
    } catch (error) {
      if (error instanceof ApiError && error.status === 429) {
        noteTokenRateLimit(error.retryAfterSeconds);
      }
      throw error;
    }
  });
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  inflight.set(key, run);
  const clear = () => {
    if (inflight.get(key) === run) inflight.delete(key);
  };
  signal?.addEventListener("abort", clear, { once: true });
  try {
    return await run;
  } finally {
    clear();
  }
}

/** Count token POSTs if 16 tiles fail for a minute and reuse a still-valid token. */
export function tokenFetchesForFailingTiles(input: {
  tiles: number;
  durationMs: number;
  reuseValidToken: boolean;
  retryDelayMs: (attempt: number) => number;
}): number {
  let fetches = input.tiles;
  if (!input.reuseValidToken) {
    for (let tile = 0; tile < input.tiles; tile += 1) {
      let elapsed = 0;
      let attempt = 0;
      while (elapsed < input.durationMs) {
        attempt += 1;
        elapsed += input.retryDelayMs(attempt);
        if (elapsed < input.durationMs) fetches += 1;
      }
    }
  }
  return fetches;
}
