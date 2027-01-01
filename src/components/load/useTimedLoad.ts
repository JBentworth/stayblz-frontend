import { useEffect, useRef, useState } from "react";
import { onAccountChange } from "../../accountMemory";
import { ApiError } from "../../api";

/** A data request gives up after this long so a slow or stuck API cannot leave a spinner up. */
export const DATA_TIMEOUT_MS = 8_000;
/** Meetings for the upcoming window can take longer than a small panel on a phone. */
export const MEETINGS_TIMEOUT_MS = 20_000;

const memory = new Map<string, unknown>();
onAccountChange(() => memory.clear());
const storageKey = (key: string) => `stayblz.load.${key}`;

function readStored<T>(key: string): T | null {
  const held = memory.get(key);
  if (held !== undefined) return held as T;
  try {
    const raw = sessionStorage.getItem(storageKey(key));
    if (!raw) return null;
    const value = JSON.parse(raw) as T;
    memory.set(key, value);
    return value;
  } catch {
    return null;
  }
}

function remember<T>(key: string, value: T) {
  memory.set(key, value);
  try {
    sessionStorage.setItem(storageKey(key), JSON.stringify(value));
  } catch {
    /* A full session store still keeps the value for this visit. */
  }
}

export function loadError(error: unknown, timedOut: boolean): string {
  if (timedOut || (error instanceof ApiError && error.code === "timeout")) return "This is taking too long to load.";
  const message = error instanceof Error ? error.message.trim() : "";
  if (message && message.length < 180 && !/sql|stack|token|exception/i.test(message)) return message;
  if (error instanceof ApiError && [502, 503, 504].includes(error.status)) return "Stayblz is busy right now.";
  return "This couldn't be loaded just now.";
}

/** Runs `load` and rejects after `ms` so the caller can show Try again. */
export function runTimed<T>(load: (signal: AbortSignal) => Promise<T>, ms = DATA_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ms);
  return load(controller.signal).catch((error) => {
    if (timedOut) throw new Error(loadError(error, true));
    throw error;
  }).finally(() => window.clearTimeout(timer));
}

/**
 * One data read for a screen. A timeout or a 503 keeps the last good answer
 * (this visit, and this browser tab) and reports an error the screen can retry.
 * Retry aborts the previous request and starts a new one.
 */
export function useTimedLoad<T>(key: string, load: (signal: AbortSignal, meta: { retry: boolean }) => Promise<T>, deps: readonly unknown[], timeoutMs = DATA_TIMEOUT_MS) {
  const [data, setData] = useState<T | null>(() => (key ? readStored<T>(key) : null));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(() => !!key && !readStored(key));
  const [attempt, setAttempt] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    if (!key) {
      setLoading(false);
      return;
    }
    const held = readStored<T>(key);
    // A new key is a new question. Keep the last answer only when this key already has one.
    setData(held);
    const controller = new AbortController();
    let live = true;
    let settled = false;
    setLoading(!held);
    setError("");
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    loadRef.current(controller.signal, { retry: attempt > 0 })
      .then((value) => {
        // A finished answer stays, even if the timeout signal fired in the same moment.
        if (!live) return;
        settled = true;
        remember(key, value);
        setData(value);
        setError("");
      })
      .catch((reason) => {
        if (!live) return;
        settled = true;
        if (controller.signal.aborted) setError(loadError(reason, true));
        else setError(loadError(reason, false));
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (!live) return;
        setLoading(false);
        if (!settled && !readStored(key)) setError((current) => current || "This couldn't be loaded just now.");
      });
    return () => {
      live = false;
      window.clearTimeout(timer);
      controller.abort();
    };
    // `load` is read from the latest render. `deps` is the caller's refresh list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt, timeoutMs, ...deps]);

  return {
    data,
    loading,
    error,
    retry: () => setAttempt((n) => n + 1),
  };
}
