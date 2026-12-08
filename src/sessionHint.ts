/**
 * A one-word note on this device: was Stayblz signed in or signed out the last time it knew?
 * It lets the first screen appear without waiting (signed out → the log in page shows at once) and lets
 * public/boot.js ask "am I still signed in?" while the app is still downloading. It holds nothing about the
 * account and grants nothing: the session is an HttpOnly cookie the page can't read, checked by the server.
 */
const KEY = "stayblz.session";
export type SessionHint = "in" | "out" | "unknown";

export function sessionHint(): SessionHint {
  try {
    const value = localStorage.getItem(KEY);
    return value === "1" ? "in" : value === "0" ? "out" : "unknown";
  } catch {
    return "unknown";
  }
}

export function rememberSession(signedIn: boolean) {
  try {
    localStorage.setItem(KEY, signedIn ? "1" : "0");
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
