import { renewPass, renewRefused } from "./api";
import { forgetPass, markPass, passEndsAt } from "./passClock";

/**
 * Renews the sign-in pass a few minutes before it runs out, while someone is signed in (QA's "HTTP 401" report,
 * 2026-12-10). Before this, the first request after the hour got a 401 and then renewed, which shows as a red
 * error in the browser's console, and pictures loaded straight into <img> (avatars, chat photos, task
 * screenshots) failed until something else renewed. Requests still renew after a 401 as a fallback (a laptop
 * that slept through the hour, storage blocked).
 * Started by auth.tsx when a user is known; stopped on log out.
 */
const EARLY_MS = 5 * 60_000;
const RETRY_MS = 60_000;
let timer = 0;
let running = false;

function schedule(): void {
  window.clearTimeout(timer);
  if (!running) return;
  const ends = passEndsAt();
  const wait = ends ? Math.max(1_000, ends - EARLY_MS - Date.now()) : RETRY_MS;
  // Browsers cap timers near 24 days; a pass is an hour, so this is only a guard.
  timer = window.setTimeout(() => void due(), Math.min(wait, 60 * 60_000));
}

async function due(): Promise<void> {
  if (!running) return;
  const ends = passEndsAt();
  if (ends && ends - EARLY_MS > Date.now()) return schedule(); // another tab already renewed
  // Claim the renewal for a minute so other open tabs don't all renew at once.
  markPass(EARLY_MS / 1000 + RETRY_MS / 1000);
  const ok = await renewPass().catch(() => false);
  // Refused (signed out on another device or tab): stop; the next request's 401 shows the sign-in page.
  if (!ok && renewRefused) return stopSessionKeeper(false);
  if (!ok) markPass(EARLY_MS / 1000 + RETRY_MS / 1000); // offline: look again in a minute
  schedule();
}

function wake(): void {
  if (running && document.visibilityState === "visible") void due();
}

export function startSessionKeeper(secondsLeft?: number): void {
  if (typeof secondsLeft === "number") markPass(secondsLeft);
  if (running) return schedule();
  running = true;
  // Timers stop while a laptop sleeps or a phone app is in the background: check again on return.
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("online", wake);
  schedule();
}

/** `forget` = signed out: drop the shared clock too (not at start-up, while other tabs may still be signed in). */
export function stopSessionKeeper(forget = true): void {
  running = false;
  window.clearTimeout(timer);
  document.removeEventListener("visibilitychange", wake);
  window.removeEventListener("online", wake);
  if (forget) forgetPass();
}
