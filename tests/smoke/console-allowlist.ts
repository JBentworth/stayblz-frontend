/**
 * Known console noise for logged-out prod smoke. Keep this list small and explicit.
 * Real app errors, 5xx failures, and error-boundary text must not be added here.
 */
export const CONSOLE_ALLOWLIST: Array<string | RegExp> = [
  // Logged-out visits always probe the session; a 401 is the signed-out answer, not a page crash.
  /Failed to load resource: the server responded with a status of 401/i,
  /\/api\/auth\/(me|session|refresh).*401/i,
  // Chromium sometimes reports a cancelled navigation as a console error during SPA redirects.
  /net::ERR_ABORTED/i,
  // Third-party embeds can warn without breaking Stayblz pages.
  /Download the React DevTools/i,
];

export function isAllowedConsoleError(text: string): boolean {
  return CONSOLE_ALLOWLIST.some((rule) => (typeof rule === "string" ? text.includes(rule) : rule.test(text)));
}
