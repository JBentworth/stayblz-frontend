import { isAppPath } from "./appPaths";
import { isPPDestination } from "./components/pps/catalog";
import { isHorseShareId } from "./share/horseShareId";

/**
 * Pages we may send people to after they sign in (never an outside address).
 * Any real signed-in page counts, including its query string, so a shared link
 * opens again after log in. Stallion breed pages (`/stallions/quarter-horses`
 * and the rest) are covered because `/stallions` is an app path. Updates stay
 * allowed too: they are public, and "Manage posts" is reached from the same address.
 */
export const allowedDestination = (value: unknown): value is string => {
  if (typeof value !== "string" || value.length < 1 || value.length > 2048) return false;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f]/.test(value)) return false;
  const path = value.split(/[?#]/, 1)[0];
  // Race-data keys such as /h/gallops|classic legacy (and the encoded form) are public horse pages.
  if (path.startsWith("/h/")) {
    const id = path.slice(3);
    return !!id && !id.includes("/") && isHorseShareId(id);
  }
  if (!/^\/[A-Za-z0-9/_\-.]*$/.test(path)) return false;
  if (isAppPath(path)) return true;
  if (/^\/updates(\/manage(\/[A-Za-z0-9-]{1,80})?|\/[a-z0-9-]{1,80})?$/.test(path)) return true;
  // A shared community post, including its ref and utm query, so sign-in returns there.
  if (/^\/p\/[A-Za-z0-9_-]{1,80}$/.test(path)) return true;
  if (/^\/(?:care\/invite|invite)\/[0-9a-f]{64}$/.test(path)) return true;
  if (/^\/invite\/client\/[A-Za-z0-9._~-]{8,120}$/.test(path)) return true;
  if (/^\/barn-watch\/invite\/member\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(path)) return true;
  if (/^\/barn-watch\/invite\/[A-Za-z0-9._~-]{8,160}$/.test(path)) return true;
  if (/^\/handoff\/[0-9a-f]{64}$/.test(path)) return true;
  if (/^\/pay\/(?:[0-9a-f]{64}|[A-Za-z0-9_-]{22})$/.test(path)) return true;
  return isPPDestination(path);
};

/** Where a signed-in visitor goes from the home, log in or sign up address. */
export function signedInDestination(state: unknown): string {
  const wanted = (state as { destination?: unknown } | null)?.destination;
  return allowedDestination(wanted) ? wanted : "/dashboard";
}

const RETURN_KEY = "stayblz.auth.returnTo";

/** Kept on this browser while Google's page is open, in case the API returns to /login without returnTo. */
export function rememberAuthReturn(destination: string) {
  try {
    if (allowedDestination(destination) && destination !== "/dashboard") sessionStorage.setItem(RETURN_KEY, destination);
    else sessionStorage.removeItem(RETURN_KEY);
  } catch {
    /* The address can still carry returnTo. */
  }
}

export function storedAuthReturn(): string {
  try {
    const value = sessionStorage.getItem(RETURN_KEY);
    return allowedDestination(value) ? value : "";
  } catch {
    return "";
  }
}

export function clearAuthReturn() {
  try {
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    /* Already gone. */
  }
}
