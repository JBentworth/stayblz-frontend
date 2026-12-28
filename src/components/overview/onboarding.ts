import { api, ApiError } from "../../api";

/**
 * Onboarding funnel events.
 *
 * POST /api/dashboard/growth/events
 * {
 *   event: "onboarding_strip_viewed"
 *     | "onboarding_step_clicked"
 *     | "onboarding_step_completed"
 *     | "onboarding_share_completed"
 *     | "onboarding_alerts_enabled"
 *     | "onboarding_horse_followed"
 *     | "onboarding_dismissed",
 *   stepKey: string | null,
 *   channel: string | null,
 *   surface: "dashboard",
 *   completedCount: number
 * }
 *
 * A 404 (the route is not on the API yet) is ignored. Any other failure is ignored too,
 * so a missing endpoint never blocks the checklist.
 */
export const ONBOARDING_EVENTS = [
  "onboarding_strip_viewed",
  "onboarding_step_clicked",
  "onboarding_step_completed",
  "onboarding_share_completed",
  "onboarding_alerts_enabled",
  "onboarding_horse_followed",
  "onboarding_dismissed",
] as const;

export type OnboardingEvent = (typeof ONBOARDING_EVENTS)[number];

export type OnboardingEventBody = {
  event: OnboardingEvent;
  stepKey: string | null;
  channel: string | null;
  surface: "dashboard";
  completedCount: number;
};

const posted = new Set<string>();

export function trackOnboardingEvent(
  event: OnboardingEvent,
  detail: { stepKey?: string; channel?: string; completedCount: number },
): void {
  if (typeof window !== "undefined" && window.location.pathname !== "/dashboard") return;
  if (!Number.isFinite(detail.completedCount) || detail.completedCount < 0) return;
  const body: OnboardingEventBody = {
    event,
    stepKey: detail.stepKey ?? null,
    channel: detail.channel ?? null,
    surface: "dashboard",
    completedCount: detail.completedCount,
  };
  const key = JSON.stringify(body);
  if (posted.has(key)) return;
  posted.add(key);
  void api.post("/api/dashboard/growth/events", body, { background: true }).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) return;
  });
}

const GROUP: Record<string, string> = {
  profile: "profile",
  horse: "horse",
  add_horse: "horse",
  follow: "follow",
  follow_horse: "follow",
  community: "community",
  members: "community",
  alerts: "alerts",
  enable_alerts: "alerts",
  claim: "claim",
  claim_game: "claim",
  nominations: "claim",
  invite: "share",
  share: "share",
  share_or_invite: "share",
};

export type OnboardingAction = "profile" | "follow" | "alerts" | "share" | "link";

/** Follow, alerts, and share open a sheet on the dashboard. A href of /dashboard never navigates. */
export function onboardingAction(step: { key: string; href: string }): OnboardingAction {
  if (step.key === "profile") return "profile";
  if (step.key === "follow" || step.key === "follow_horse") return "follow";
  if (step.key === "alerts" || step.key === "enable_alerts") return "alerts";
  if (step.key === "invite" || step.key === "share" || step.key === "share_or_invite") return "share";
  if (step.href === "/dashboard" || step.href === "#gd-invite") return "share";
  return "link";
}

export function sameOnboardingStep(a: string, b: string): boolean {
  return (GROUP[a] ?? a) === (GROUP[b] ?? b);
}

const collapseKey = (userId: string) => `stayblz.onboarding.collapsed.${userId}`;

export function readOnboardingCollapsed(userId: string): boolean | null {
  try {
    const raw = localStorage.getItem(collapseKey(userId));
    if (raw === "1") return true;
    if (raw === "0") return false;
    return null;
  } catch {
    return null;
  }
}

export function writeOnboardingCollapsed(userId: string, collapsed: boolean): void {
  try {
    localStorage.setItem(collapseKey(userId), collapsed ? "1" : "0");
  } catch {
    /* The card still collapses for this visit. */
  }
}

const doneKey = (userId: string) => `stayblz.onboarding.done.${userId}`;

export function readOnboardingDone(userId: string): Set<string> {
  try {
    const raw = localStorage.getItem(doneKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : []);
  } catch {
    return new Set();
  }
}

export function rememberOnboardingDone(userId: string, stepKey: string): void {
  const done = readOnboardingDone(userId);
  done.add(stepKey);
  const group = GROUP[stepKey] ?? stepKey;
  for (const [key, name] of Object.entries(GROUP)) if (name === group) done.add(key);
  try {
    localStorage.setItem(doneKey(userId), JSON.stringify([...done]));
  } catch {
    /* The checkmark still shows for this visit. */
  }
}

const SAFE_TOKEN = /^[A-Za-z0-9._~-]{1,120}$/;

/** https://stayblz-app.com/?ref=<userId>&utm_campaign=onboarding_invite */
export function onboardingInviteUrl(userId: string): string {
  const params = new URLSearchParams();
  const ref = userId.trim();
  if (SAFE_TOKEN.test(ref)) params.set("ref", ref);
  params.set("utm_campaign", "onboarding_invite");
  return `https://stayblz-app.com/?${params.toString()}`;
}

export const INVITE_BLURB = "Come see the horses I follow on Stayblz.";

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    try {
      const input = document.createElement("textarea");
      input.value = value;
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.left = "-9999px";
      document.body.appendChild(input);
      input.select();
      const ok = document.execCommand("copy");
      input.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
