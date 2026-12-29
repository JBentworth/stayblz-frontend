import { isNativeStayblzApp } from "../lib/native-app";

/**
 * Paper-ticket coaching is a web module. It stays hidden unless GET /api/features
 * reports paperTicketCoach, and it stays hidden inside the Capacitor iOS and
 * Android store shells while those apps are in review.
 */
export function paperTicketCoachOpen(
  flags: { paperTicketCoach?: boolean },
  ua = typeof navigator === "undefined" ? "" : navigator.userAgent,
): boolean {
  if (flags.paperTicketCoach !== true) return false;
  return !isNativeStayblzApp(ua);
}
