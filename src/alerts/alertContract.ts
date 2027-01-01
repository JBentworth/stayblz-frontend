/** Category toggles on /settings/notifications. Keys match the engagement alert types where the bell already has one. */
export const ALERT_CATEGORIES = [
  { key: "tv_live", label: "Horses about to run", hint: "When a followed horse is about to run, or a track goes live." },
  { key: "racing", label: "Horses you follow", hint: "Entries, scratches, results, and workouts for horses you follow." },
  { key: "new_members", label: "New on Stayblz", hint: "New members who match you." },
  { key: "welcome", label: "Welcome", hint: "A short welcome series after you join." },
  { key: "horse_added", label: "Horses added", hint: "When someone adds a horse." },
  { key: "results_ready", label: "Results ready", hint: "When results are in at a track." },
  { key: "nomination", label: "Nominations", hint: "Nomination deadlines, 7 days, 2 days, and the day of." },
  { key: "win_back", label: "Come back", hint: "A note when a followed horse runs and you have been away." },
  { key: "weekly_racing_digest", label: "Your week on Stayblz", hint: "A Monday note with your real counts." },
  { key: "community", label: "Community", hint: "Likes and comments on your posts." },
  { key: "pre_race_followed", label: "Followed horse pre-race", hint: "When a horse you follow is about to race." },
  { key: "pre_race_community", label: "Community horse pre-race", hint: "When a horse other members follow is about to race." },
] as const;

export type AlertCategoryKey = (typeof ALERT_CATEGORIES)[number]["key"];

export interface AlertPrefs {
  timezone: string;
  quietStart: number;
  quietEnd: number;
  dailyPushCap: number;
  liveRacing: boolean;
}

export const DEFAULT_PREFS: AlertPrefs = {
  timezone: "America/Denver",
  quietStart: 21,
  quietEnd: 7,
  dailyPushCap: 5,
  liveRacing: true,
};

export const PROMPT_GAP_MS = 3 * 24 * 60 * 60 * 1000;
const DEFAULTS_KEY = "stayblz.alerts.defaultsOn";
const PROMPT_KEY = "stayblz.alerts.promptDismissedAt";
const FIRST_SEEN_KEY = "stayblz.alerts.firstSeenAt";
const FOLLOW_COUNT_KEY = "stayblz.alerts.followCount";
const SIGNUP_ASKED_KEY = "stayblz.alerts.signupAsked";

export function alertRefId(ref: string | null): string | null {
  if (!ref) return null;
  const value = ref.trim();
  if (value.startsWith("alert:")) {
    const id = value.slice("alert:".length).trim();
    return id || null;
  }
  return /^[0-9a-f-]{36}$/i.test(value) ? value : null;
}

export function pushPermissionDenied(): boolean {
  try {
    return typeof Notification !== "undefined" && Notification.permission === "denied";
  } catch {
    return false;
  }
}

export function promptAllowed(now = Date.now()): boolean {
  if (pushPermissionDenied()) return false;
  return promptGapOpen(now);
}

/** True when Maybe later has not hidden the sheet for the 3-day gap. A blocked browser can still see the push-first sheet. */
export function promptGapOpen(now = Date.now()): boolean {
  try {
    const at = Number(localStorage.getItem(PROMPT_KEY) ?? 0);
    return !at || now - at >= PROMPT_GAP_MS;
  } catch {
    return true;
  }
}

/** First settings visit turns alert types and email on. Later visits keep the member's own choices. */
export function alertDefaultsPending(): boolean {
  try {
    return localStorage.getItem(DEFAULTS_KEY) !== "1";
  } catch {
    return true;
  }
}

export function rememberAlertDefaults() {
  try {
    localStorage.setItem(DEFAULTS_KEY, "1");
  } catch {
    /* The next visit can apply the defaults again. */
  }
}

export function rememberPromptDismissed(now = Date.now()) {
  try {
    localStorage.setItem(PROMPT_KEY, String(now));
  } catch {
    /* The next visit can ask again. */
  }
}

export function noteFollow(): number {
  try {
    const next = Number(localStorage.getItem(FOLLOW_COUNT_KEY) ?? 0) + 1;
    localStorage.setItem(FOLLOW_COUNT_KEY, String(next));
    return next;
  } catch {
    return 1;
  }
}

export function firstSeenAt(now = Date.now()): number {
  try {
    const stored = Number(localStorage.getItem(FIRST_SEEN_KEY) ?? 0);
    if (stored) return stored;
    localStorage.setItem(FIRST_SEEN_KEY, String(now));
    return now;
  } catch {
    return now;
  }
}

export function signupPromptDue(now = Date.now()): boolean {
  try {
    if (localStorage.getItem(SIGNUP_ASKED_KEY)) return false;
    return now - firstSeenAt(now) >= 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export function rememberSignupAsked() {
  try {
    localStorage.setItem(SIGNUP_ASKED_KEY, "1");
  } catch {
    /* Ask again only if storage is blocked and the 7-day gap still allows it. */
  }
}

