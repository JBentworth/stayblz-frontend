import { isAppPath } from "./appPaths";
import { isPPDestination } from "./components/pps/catalog";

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
  if (!/^\/[A-Za-z0-9/_\-.]*$/.test(path)) return false;
  if (isAppPath(path)) return true;
  if (/^\/updates(\/manage(\/[A-Za-z0-9-]{1,80})?|\/[a-z0-9-]{1,80})?$/.test(path)) return true;
  // A shared community post, including its ref and utm query, so sign-in returns there.
  if (/^\/p\/[A-Za-z0-9_-]{1,80}$/.test(path)) return true;
  if (/^\/h\/[A-Za-z0-9_-]{1,480}$/.test(path)) return true;
  if (/^\/(?:care\/invite|invite)\/[0-9a-f]{64}$/.test(path)) return true;
  if (/^\/invite\/client\/[A-Za-z0-9._~-]{8,120}$/.test(path)) return true;
  return isPPDestination(path);
};

/** Where a signed-in visitor goes from the home, log in or sign up address. */
export function signedInDestination(state: unknown): string {
  const wanted = (state as { destination?: unknown } | null)?.destination;
  return allowedDestination(wanted) ? wanted : "/dashboard";
}
