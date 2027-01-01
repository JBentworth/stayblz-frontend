import { netStatus, tracksSlowRequest } from "./netStatus";
import { markPass } from "./passClock";
import { apiGetCacheKey, clearApiGetCache, releaseApiGet, shareApiGet, shouldCacheGet } from "./apiGetCache";
import { takePrimedClaimGet } from "./claimGamePrime";
import { takePrimedHorseGet } from "./horsePagePrime";

export { clearApiGetCache };

const TOKEN_KEY = "stayblz.token";
let memoryToken: string | null = null;
/** Vite fills this in the browser. Node unit tests import this file without Vite, so treat a missing env as local. */
const viteEnv = import.meta.env as ImportMetaEnv | undefined;

export function getToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    return import.meta.env.DEV ? localStorage.getItem(TOKEN_KEY) : null;
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  memoryToken = token;
  try {
    if (token && import.meta.env.DEV) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* Production sessions use HttpOnly cookies. */
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;
  retryAfterSeconds: number;
  /** The JSON body, when the API sent one. Empty when the response was not JSON. */
  details: Record<string, unknown>;
  constructor(
    status: number,
    message: string,
    code?: string,
    retryAfterSeconds = 0,
    details: Record<string, unknown> = {},
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
    this.details = details;
  }
}

// Production uses the same-origin /api proxy for HttpOnly session cookies.
// VITE_API_URL only overrides the API host during local development.
export const API_BASE = viteEnv?.PROD
  ? ""
  : (viteEnv?.VITE_API_URL ?? "").trim().replace(/\/+$/, "");

/** Friendly words for failures. Raw server or browser errors are never shown. What each one means: /status. */
export const friendly = {
  network:
    "We can't reach Stayblz right now. Check your internet connection and try again.",
  starting:
    "Stayblz's server isn't answering right now. It may be restarting. Please try again in a minute.",
  timeout: "Stayblz is taking too long to answer. Please try again in a moment.",
  server: "Something went wrong on our side. Please try again.",
  notFound: "We couldn't find what you were looking for.",
  unavailable: "This feature isn't available yet.",
  signedOut: "Your session has ended. Please log in again.",
  forbidden: "You don't have access to this.",
  conflict: "This changed while you were working. Reload and try again.",
  tooLarge: "That's too large to send. Try a smaller file or a shorter text.",
  busy: (seconds: number) =>
    `Too many requests in a short time. Please wait ${
      seconds >= 90 ? `${Math.ceil(seconds / 60)} minutes` : `${Math.max(1, seconds)} seconds`
    } and try again.`,
};

/** Normal requests give up after this long (a server that hangs must not leave a page spinning for ever). */
export const REQUEST_TIMEOUT_MS = 45_000;

/** Words for an answer without a usable message from the server. */
function wordsFor(status: number, retryAfter = 0): string {
  if (status === 401) return friendly.signedOut;
  if (status === 402) return friendly.unavailable;
  if (status === 403) return friendly.forbidden;
  if (status === 404) return friendly.notFound;
  if (status === 409) return friendly.conflict;
  if (status === 413) return friendly.tooLarge;
  if (status === 429) return friendly.busy(retryAfter || 60);
  if ([502, 503, 504].includes(status)) return friendly.starting;
  if (status >= 500) return friendly.server;
  return "Something went wrong. Please try again.";
}

/** A signal that aborts after `ms`, or when the caller's own signal does. `timedOut()` tells which. */
function timeoutSignal(ms: number, outer?: AbortSignal | null) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ms);
  const onAbort = () => controller.abort();
  if (outer?.aborted) controller.abort();
  else outer?.addEventListener("abort", onAbort, { once: true });
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    done: () => {
      clearTimeout(timer);
      outer?.removeEventListener("abort", onAbort);
    },
  };
}

let refreshPending: Promise<boolean> | null = null;
/** The server said no to the last renewal (signed out elsewhere, cookie gone): not worth asking again. */
export let renewRefused = false;
/** A restarting API should not hang the signed-in tab on an unbounded refresh. */
export const RENEW_TIMEOUT_MS = 9_000;
/** One short wait before the single retry, so a proxy 502 can clear without logging anyone out. */
export const RENEW_RETRY_MS = 1_300;

type RenewAttempt = "ok" | "refused" | "transient" | "failed";

function transientRenewStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

async function attemptRenew(): Promise<RenewAttempt> {
  const limit = timeoutSignal(RENEW_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE}/api/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      signal: limit.signal,
    });
    if (response.ok) {
      markPass();
      renewRefused = false;
      return "ok";
    }
    renewRefused = response.status === 401;
    if (response.status === 401) return "refused";
    return transientRenewStatus(response.status) ? "transient" : "failed";
  } catch {
    // Network drop or the bounded timeout: worth one retry. Do not treat this as a real sign-out.
    return "transient";
  } finally {
    limit.done();
  }
}

/**
 * Renews the one-hour sign-in pass from the refresh cookie. One renewal at a time for the whole page;
 * `true` = renewed. Used after a 401 and, ahead of time, by sessionKeeper.ts (so most requests never see a 401).
 * A 502/503/504, timeout, or network error retries once. A real 401 is final (`renewRefused`).
 */
export function renewPass(): Promise<boolean> {
  if (!refreshPending)
    refreshPending = (async () => {
      const first = await attemptRenew();
      if (first === "ok") return true;
      if (first !== "transient") return false;
      await pause(RENEW_RETRY_MS);
      return (await attemptRenew()) === "ok";
    })().finally(() => {
      refreshPending = null;
    });
  return refreshPending;
}
/** True when a 503 body says `code: "schema_pending"`. Reads a clone so the real body is still readable. */
async function schemaPendingBody(res: Response): Promise<boolean> {
  try {
    const data: unknown = await res.clone().json();
    if (!data || typeof data !== "object") return false;
    const bag = data as Record<string, unknown>;
    if (bag.code === "schema_pending") return true;
    const details = bag.details;
    return !!details && typeof details === "object" && (details as Record<string, unknown>).code === "schema_pending";
  } catch {
    return false;
  }
}

const AI_UNAVAILABLE_CODES = new Set([
  "ai_unavailable",
  "stayblz_ai_unavailable",
  "ai_not_configured",
  "model_unconfigured",
  "model_key_missing",
]);

/** A Stayblz AI 503 is a settled workflow answer, not a restarting server. */
async function aiUnavailableBody(res: Response): Promise<boolean> {
  if (res.status !== 503) return false;
  try {
    const data: unknown = await res.clone().json();
    if (!data || typeof data !== "object") return false;
    const bag = data as Record<string, unknown>;
    const code = String(bag.code ?? "").toLowerCase();
    if (AI_UNAVAILABLE_CODES.has(code)) return true;
    const details = bag.details;
    const nested = details && typeof details === "object" ? String((details as Record<string, unknown>).code ?? "").toLowerCase() : "";
    return AI_UNAVAILABLE_CODES.has(nested);
  } catch {
    return false;
  }
}

/** A 503 that is a settled billing answer, not a restarting server. */
async function payoutBalanceUnavailableBody(res: Response): Promise<boolean> {
  if (res.status !== 503) return false;
  try {
    const data: unknown = await res.clone().json();
    if (!data || typeof data !== "object") return false;
    const bag = data as Record<string, unknown>;
    const code = String(bag.code ?? "").toLowerCase();
    if (code === "payout_balance_unavailable") return true;
    const details = bag.details;
    const nested = details && typeof details === "object" ? String((details as Record<string, unknown>).code ?? "").toLowerCase() : "";
    return nested === "payout_balance_unavailable";
  } catch {
    return false;
  }
}

async function settledUnavailable(res: Response): Promise<boolean> {
  return (await schemaPendingBody(res)) || (await aiUnavailableBody(res)) || (await payoutBalanceUnavailableBody(res));
}

function pause(ms: number, signal?: AbortSignal | null) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function request<T>(
  path: string,
  options: RequestInit & { longPoll?: boolean; timeoutMs?: number; background?: boolean } = {},
  renewed = false,
  quietPass = 0,
): Promise<T> {
  const token = getToken();
  // A long-poll waits on the server on purpose: it must never count as "slow" (the "Still loading…" notice).
  // A background call (alerts, unread) is the same: one blip must not raise the connection notice.
  const { longPoll, timeoutMs, background, ...init } = options;
  options = init;
  const quiet = background === true;
  const settle = tracksSlowRequest({ longPoll, background }) ? netStatus.track() : () => undefined;
  const again = async (failed?: Response) => {
    if (!quiet || quietPass > 0) return null;
    // A 503 `schema_pending` or Stayblz AI unavailable is a settled answer, not a restarting server.
    if (failed && (await settledUnavailable(failed))) return null;
    await pause(700, options.signal);
    return request<T>(path, { ...options, longPoll, timeoutMs, background: true }, renewed, 1);
  };
  // Long-polls are held up to 15 s by the server; everything else should answer well inside the limit.
  const limit = timeoutSignal(timeoutMs ?? REQUEST_TIMEOUT_MS, options.signal);
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    limit.done();
    settle();
  };
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: limit.signal,
      credentials: "include",
      priority: (options as RequestInit & { priority?: RequestPriority }).priority,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    finish();
    if (limit.timedOut()) {
      if (!quiet) netStatus.noteTimeout();
      try {
        const retried = await again();
        if (retried) return retried;
      } catch (retryError) {
        if (options.signal?.aborted || (retryError instanceof DOMException && retryError.name === "AbortError")) throw retryError;
      }
      // A single request hitting its own time limit is not an unreachable server.
      throw new ApiError(0, friendly.timeout, "timeout");
    }
    // Cancelled on purpose: let callers see the abort as before.
    if (options.signal?.aborted || (error instanceof DOMException && error.name === "AbortError"))
      throw error;
    try {
      const retried = await again();
      if (retried) return retried;
    } catch (retryError) {
      if (options.signal?.aborted || (retryError instanceof DOMException && retryError.name === "AbortError")) throw retryError;
    }
    if (!quiet) netStatus.confirmDown();
    throw new ApiError(0, friendly.network, "network");
  }
  try {
    if ([502, 503, 504].includes(res.status)) {
      try {
        const retried = await again(res);
        if (retried) return retried;
      } catch (retryError) {
        if (options.signal?.aborted || (retryError instanceof DOMException && retryError.name === "AbortError")) throw retryError;
      }
      if (!quiet && !(await settledUnavailable(res))) netStatus.confirmDown();
    } else if (!quiet) netStatus.reachable();
    if (
      res.status === 401 &&
      !path.startsWith("/api/auth/") &&
      !renewed &&
      !options.signal?.aborted
    ) {
      finish();
      if (await renewPass()) return request<T>(path, { ...options, longPoll, timeoutMs, background }, true);
    }
    let data: unknown;
    try {
      data = await res.json();
    } catch {
      if (limit.timedOut() || options.signal?.aborted) {
        if (limit.timedOut() && !quiet) netStatus.noteTimeout();
        throw new ApiError(0, friendly.timeout, "timeout");
      }
      // Not our JSON: a proxy page, a sleeping server, or a missing route.
      throw new ApiError(
        res.status,
        res.ok ? friendly.server : wordsFor(res.status, 60),
        [502, 503, 504].includes(res.status) ? "server_unavailable" : res.status === 429 ? "rate_limited" : undefined,
        res.status === 503 ? 15 : res.status === 429 ? 60 : 0,
      );
    }
    if (!res.ok) {
      const details =
        data && typeof data === "object" ? (data as Record<string, unknown>) : {};
      const rawRetryHeader = res.headers.get("Retry-After");
      const retryHeader =
        rawRetryHeader && !/^\d+$/.test(rawRetryHeader.trim())
          ? (Date.parse(rawRetryHeader) - Date.now()) / 1000
          : Number(rawRetryHeader);
      const retryBody =
        typeof details.retryAfterSeconds === "number"
          ? details.retryAfterSeconds
          : 0;
      const told = Math.max(0, Number.isFinite(retryHeader) ? retryHeader : 0, Number.isFinite(retryBody) ? retryBody : 0);
      // "Too many" without a wait from the server: a minute.
      const retry = Math.min(86400, told || (res.status === 429 ? 60 : 0));
      const serverWords = typeof details.error === "string" ? details.error.trim() : "";
      // The API's own words, except its general "too many" line: then say how long to wait.
      const message =
        res.status === 429 && (!serverWords || serverWords === "Too many attempts. Please try again later.")
          ? friendly.busy(Math.ceil(retry))
          : serverWords || wordsFor(res.status, Math.ceil(retry));
      throw new ApiError(
        res.status,
        message,
        typeof details.code === "string"
          ? details.code
          : res.status === 402
            ? "feature_unavailable"
            : res.status === 429
              ? "rate_limited"
              : undefined,
        Math.ceil(retry),
        details,
      );
    }
    return data as T;
  } finally {
    finish();
  }
}

/**
 * Raw request with the same session handling as `api` (cookie or dev token, one silent session
 * renewal on 401). For bodies and answers that aren't JSON: chat file uploads and downloads.
 * Errors still come back as friendly `ApiError`s.
 */
export async function apiRaw(path: string, init: RequestInit = {}, renewed = false): Promise<Response> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: "include",
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
    });
  } catch (error) {
    if (init.signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) throw error;
    if (!path.startsWith("/api/avatars/lookup")) netStatus.confirmDown();
    throw new ApiError(0, friendly.network, "network");
  }
  if (res.status === 401 && !renewed && !init.signal?.aborted) {
    if (await renewPass()) return apiRaw(path, init, true);
  }
  const quietLookup = path.startsWith("/api/avatars/lookup");
  if ([502, 503, 504].includes(res.status)) {
    if (!quietLookup) netStatus.confirmDown();
  } else if (!quietLookup) netStatus.reachable();
  if (!res.ok) {
    let details: Record<string, unknown> = {};
    try {
      details = (await res.json()) as Record<string, unknown>;
    } catch {
      /* Not JSON. */
    }
    const retry = Math.max(
      0,
      Number(res.headers.get("Retry-After")) || 0,
      typeof details.retryAfterSeconds === "number" ? details.retryAfterSeconds : 0,
    );
    throw new ApiError(
      res.status,
      typeof details.error === "string" && details.error.trim()
        ? details.error
        : wordsFor(res.status, Math.ceil(retry)),
      typeof details.code === "string" ? details.code : undefined,
      Math.ceil(retry),
      details,
    );
  }
  return res;
}

/**
 * POST a file and report how much has gone up (fetch can't): chat files up to 100 MB. Same session handling
 * (one silent renewal on 401) and the same friendly `ApiError`s as `apiRaw`. No time limit: a big file on a slow
 * connection may take minutes, and the bar shows it moving.
 */
export async function apiUpload<T>(
  path: string,
  body: Blob,
  headers: Record<string, string>,
  onProgress?: (fraction: number) => void,
  renewed = false,
): Promise<T> {
  const token = getToken();
  const answer = await new Promise<{ status: number; text: string; retryAfter: string | null }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}${path}`);
    xhr.withCredentials = true;
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    if (onProgress)
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) onProgress(Math.min(1, event.loaded / event.total));
      };
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText, retryAfter: xhr.getResponseHeader("Retry-After") });
    xhr.onerror = () => {
      netStatus.confirmDown();
      reject(new ApiError(0, friendly.network, "network"));
    };
    xhr.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
    xhr.send(body);
  });
  if (answer.status === 401 && !renewed) {
    if (await renewPass()) return apiUpload<T>(path, body, headers, onProgress, true);
  }
  if ([502, 503, 504].includes(answer.status)) netStatus.confirmDown();
  else netStatus.reachable();
  let details: Record<string, unknown> = {};
  try {
    details = JSON.parse(answer.text) as Record<string, unknown>;
  } catch {
    /* Not JSON: a proxy page. */
  }
  if (answer.status < 200 || answer.status >= 300) {
    const retry = Math.max(0, Number(answer.retryAfter) || 0, typeof details.retryAfterSeconds === "number" ? details.retryAfterSeconds : 0);
    throw new ApiError(
      answer.status,
      typeof details.error === "string" && details.error.trim() ? details.error : wordsFor(answer.status, Math.ceil(retry)),
      typeof details.code === "string" ? details.code : undefined,
      Math.ceil(retry),
    );
  }
  return details as T;
}

function abortError() {
  return new DOMException("Aborted", "AbortError");
}

function waitForSharedGet<T>(pending: Promise<T>, key: string, signal?: AbortSignal): Promise<T> {
  if (!signal) {
    return pending.finally(() => releaseApiGet(key, false));
  }
  if (signal.aborted) {
    releaseApiGet(key, true);
    return Promise.reject(abortError());
  }
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const finish = (aborted: boolean) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", onAbort);
      releaseApiGet(key, aborted);
    };
    const onAbort = () => {
      finish(true);
      reject(abortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    pending.then(
      (value) => {
        finish(false);
        resolve(value);
      },
      (error) => {
        finish(false);
        reject(error);
      },
    );
  });
}

async function mutate<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } finally {
    clearApiGetCache();
  }
}

export const api = {
  /** `longPoll`: the server holds this request until something changes (not counted as a slow request). */
  get: <T>(
    path: string,
    options?: { signal?: AbortSignal; headers?: Record<string, string>; longPoll?: boolean; timeoutMs?: number; background?: boolean; cache?: RequestCache; priority?: RequestPriority },
  ) => {
    if (options?.longPoll || options?.cache === "no-store" || options?.cache === "reload" || !shouldCacheGet(path)) {
      return request<T>(path, options);
    }
    const key = apiGetCacheKey(path, options?.headers);
    // Track at the waiter so a later primary caller still counts if a background widget started the same GET.
    const shared = shareApiGet(key, path, (signal) => {
      const primed = takePrimedHorseGet(path) ?? takePrimedClaimGet(path);
      if (!primed) return request<T>(path, { ...options, signal, background: true });
      return primed.then(
        (body) => body as T,
        () => request<T>(path, { ...options, signal, background: true }),
      );
    });
    const foreground = options?.background !== true;
    const settle = foreground ? netStatus.track() : () => undefined;
    return waitForSharedGet(shared.promise, key, options?.signal).then(
      (value) => {
        settle();
        if (foreground) netStatus.reachable();
        return value;
      },
      (error) => {
        settle();
        if (foreground && error instanceof ApiError && error.code === "timeout") netStatus.noteTimeout();
        if (
          foreground &&
          error instanceof ApiError &&
          (error.code === "network" || error.code === "server_unavailable")
        )
          netStatus.confirmDown();
        throw error;
      },
    );
  },
  /** `timeoutMs`: for the rare request that may run longer than REQUEST_TIMEOUT_MS (big admin imports). */
  post: <T>(
    path: string,
    body?: unknown,
    options?: { signal?: AbortSignal; headers?: Record<string, string>; timeoutMs?: number; background?: boolean },
  ) => {
    const run = () =>
      request<T>(path, {
        method: "POST",
        ...options,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    // Session checks are not data writes. Clearing GET cache here dropped the 60s Race Entries board.
    if (path === "/api/auth/session" || path === "/api/auth/refresh") return run();
    return mutate(run);
  },
  patch: <T>(
    path: string,
    body: unknown,
    options?: { headers?: Record<string, string> },
  ) =>
    mutate(() =>
      request<T>(path, {
        method: "PATCH",
        body: JSON.stringify(body),
        ...options,
      }),
    ),
  put: <T>(path: string, body: unknown, options?: { headers?: Record<string, string> }) =>
    mutate(() => request<T>(path, { method: "PUT", body: JSON.stringify(body), ...options })),
  delete: <T>(path: string, options?: { headers?: Record<string, string>; body?: unknown }) =>
    mutate(() =>
      request<T>(path, {
        method: "DELETE",
        headers: options?.headers,
        body: options?.body === undefined ? undefined : JSON.stringify(options.body),
      }),
    ),
};
