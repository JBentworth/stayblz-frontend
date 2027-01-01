import type { TvStoredSession } from "./types";

export const TV_SESSION_KEY = "stayblz.barnWatchTv.session";
/** Leftover key from an earlier draft. Pairing secrets stay in memory only. */
export const TV_PAIRING_KEY = "stayblz.barnWatchTv.pairing";

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

function remove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* storage unavailable */
  }
}

export function readStoredSession(): TvStoredSession | null {
  const bag = readJson(TV_SESSION_KEY);
  if (!bag || typeof bag !== "object") return null;
  const row = bag as Record<string, unknown>;
  if (row.paired !== true) return null;
  return {
    paired: true,
    barnId: typeof row.barnId === "string" ? row.barnId : "",
    displayName: typeof row.displayName === "string" ? row.displayName : "Barn TV",
    expiresAt: typeof row.expiresAt === "string" ? row.expiresAt : "",
  };
}

export function writeStoredSession(session: TvStoredSession) {
  writeJson(TV_SESSION_KEY, session);
}

export function clearStoredSession() {
  remove(TV_SESSION_KEY);
}

/** Drop any previously saved pairing secret. The claim secret is never written to storage. */
export function clearStoredPairing() {
  remove(TV_PAIRING_KEY);
}
