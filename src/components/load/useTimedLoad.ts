import { useEffect, useState } from "react";
import { ApiError } from "../../api";

/** A data request gives up after this long so a slow or stuck API cannot leave a spinner up. */
export const DATA_TIMEOUT_MS = 8_000;

const memory = new Map<string, unknown>();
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
 */
export function useTimedLoad<T>(key: string, load: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[]) {
  const [data, setData] = useState<T | null>(() => (key ? readStored<T>(key) : null));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(() => !!key && !readStored(key));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!key) {
      setLoading(false);
      return;
    }
    const held = readStored<T>(key);
    if (held) setData(held);
    let live = true;
    setLoading(true);
    setError("");
    runTimed((signal) => load(signal))
      .then((value) => {
        if (!live) return;
        remember(key, value);
        setData(value);
        setError("");
      })
      .catch((reason) => {
        if (!live) return;
        setError(reason instanceof Error && reason.message ? reason.message : loadError(reason, false));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
    // `load` is read from the latest render. `deps` is the caller's refresh list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt, ...deps]);

  return {
    data,
    loading,
    error,
    retry: () => setAttempt((n) => n + 1),
  };
}
