/**
 * A one-word note on this device: was Stayblz signed in or signed out the last time it knew?
 * It lets the first screen appear without waiting (signed out → the log in page shows at once) and lets
 * public/boot.js ask "am I still signed in?" while the app is still downloading.
 * A signed-in device may also keep a lightweight user snapshot so the app shell can open at once while
 * /api/auth/session revalidates. The snapshot grants nothing: the session is an HttpOnly cookie the page
 * can't read, checked by the server. Incomplete 2-step logins and "View as" sessions are never stored.
 */
import type { User } from "./types";

const KEY = "stayblz.session";
export const USER_SNAPSHOT_KEY = "stayblz.session.user";
export type SessionHint = "in" | "out" | "unknown";

type SnapshotUser = User & { twoFactorRequired?: boolean };

export function sessionHint(): SessionHint {
  try {
    const value = localStorage.getItem(KEY);
    return value === "1" ? "in" : value === "0" ? "out" : "unknown";
  } catch {
    return "unknown";
  }
}

/** True when this user may be shown from cache: fully signed in, not waiting on 2-step, not viewing as someone else. */
export function canCacheUserSnapshot(user: SnapshotUser | null | undefined): user is User {
  if (!user || typeof user !== "object") return false;
  if (typeof user.id !== "string" || !user.id.trim()) return false;
  if (typeof user.username !== "string" || !user.username.trim()) return false;
  if (typeof user.displayName !== "string" || !user.displayName.trim()) return false;
  if (typeof user.role !== "string" || !user.role.trim()) return false;
  if (user.mfaPending || user.twoFactorRequired) return false;
  if (user.actingRole) return false;
  return true;
}

function snapshotFrom(user: User): User {
  const next: User = {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
  };
  if (user.platformRole) next.platformRole = user.platformRole;
  if (user.accountStatus) next.accountStatus = user.accountStatus;
  if (user.email) next.email = user.email;
  if (typeof user.emailVerified === "boolean") next.emailVerified = user.emailVerified;
  if (typeof user.passwordSetupRequired === "boolean") next.passwordSetupRequired = user.passwordSetupRequired;
  if (user.mfa) next.mfa = { enabled: !!user.mfa.enabled, verified: !!user.mfa.verified };
  if (user.profile) {
    next.profile = {
      firstName: user.profile.firstName,
      lastName: user.profile.lastName,
      country: user.profile.country,
      racingRole: user.profile.racingRole,
      communityRoles: user.profile.communityRoles,
      organisation: user.profile.organisation,
      city: user.profile.city,
    };
  }
  if (user.preferences) next.preferences = user.preferences;
  if (typeof user.teamTasks === "boolean") next.teamTasks = user.teamTasks;
  return next;
}

export function clearUserSnapshot() {
  try {
    localStorage.removeItem(USER_SNAPSHOT_KEY);
  } catch {
    /* Storage blocked: nothing was kept. */
  }
}

export function rememberUserSnapshot(user: User | null) {
  try {
    if (!canCacheUserSnapshot(user)) {
      localStorage.removeItem(USER_SNAPSHOT_KEY);
      return;
    }
    localStorage.setItem(USER_SNAPSHOT_KEY, JSON.stringify(snapshotFrom(user)));
  } catch {
    /* A convenience: the app simply waits for the server next time. */
  }
}

export function cachedUserSnapshot(): User | null {
  if (sessionHint() !== "in") return null;
  try {
    const raw = localStorage.getItem(USER_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SnapshotUser;
    if (!canCacheUserSnapshot(parsed)) {
      localStorage.removeItem(USER_SNAPSHOT_KEY);
      return null;
    }
    const owner = localStorage.getItem("stayblz.account-owner");
    if (owner && owner !== parsed.id) return null;
    return snapshotFrom(parsed);
  } catch {
    return null;
  }
}

export function rememberSession(signedIn: boolean) {
  try {
    localStorage.setItem(KEY, signedIn ? "1" : "0");
    if (!signedIn) localStorage.removeItem(USER_SNAPSHOT_KEY);
  } catch {
    /* A convenience: the app simply waits for the server next time. */
  }
}

/**
 * The answer public/boot.js started fetching before the app loaded. It serves the first sign-in check only:
 * `usedPrimedSession()` retires it once that check has read it (later checks must ask the server again).
 */
let primed: Promise<unknown> | null | undefined;
export function primedSession<T>(): Promise<T | null> | null {
  if (primed === undefined) {
    const holder = window as unknown as { __stayblzSession?: Promise<unknown> };
    primed = holder.__stayblzSession ?? null;
    delete holder.__stayblzSession;
  }
  return primed as Promise<T | null> | null;
}
export function usedPrimedSession() {
  primed = null;
}
