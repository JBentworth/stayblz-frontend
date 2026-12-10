/**
 * When this browser's sign-in pass runs out (the server's pass lasts an hour). Kept in localStorage so every open
 * tab shares one clock and only one of them renews. It holds a time only, nothing that grants access.
 * Written by api.ts (each renewal), auth.tsx (log in, start-up check); read by sessionKeeper.ts.
 */
const KEY = "stayblz.pass";
export const PASS_SECONDS = 3600;
// Same clock in memory, for browsers that block storage (otherwise the keeper would renew every minute).
let memory = 0;

export function markPass(secondsLeft = PASS_SECONDS): void {
  memory = Date.now() + Math.max(0, secondsLeft) * 1000;
  try {
    localStorage.setItem(KEY, String(Date.now() + Math.max(0, secondsLeft) * 1000));
  } catch {
    /* Storage blocked: the keeper falls back to renewing after a 401. */
  }
}

/** Milliseconds since 1970 when the pass ends; 0 = unknown. */
export function passEndsAt(): number {
  try {
    return Number(localStorage.getItem(KEY)) || memory;
  } catch {
    return memory;
  }
}

export function forgetPass(): void {
  memory = 0;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to forget */
  }
}
