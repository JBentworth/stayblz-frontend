import { fmtTime } from "../appTime";
import type { PauseMinutes, WatchEvent, WatchSuppressedReason } from "./types";

export const PAUSE_CHOICES: PauseMinutes[] = [15, 30, 60];
export const DEFAULT_PAUSE_MINUTES: PauseMinutes = 30;

const CRITICAL_TYPES = new Set(["down_long", "foal_watch_offline", "no_video", "offline", "test_alert"]);

export function eventTypeLabel(type: string): string {
  const value = type.trim().toLowerCase();
  if (value === "restless") return "Restless";
  if (value === "up_down" || value === "up-and-down") return "Up and down";
  if (value === "down_long") return "Down a long time";
  if (value === "foal_watch_offline" || value === "no_video" || value === "offline") return "Camera stopped watching";
  if (value === "foaling") return "Foaling";
  if (!value) return "Alert";
  return value.replace(/_/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());
}

export function eventTypeWord(type: string): string {
  return eventTypeLabel(type).toLowerCase();
}

export function eventHeading(event: Pick<WatchEvent, "type" | "cameraName">): string {
  const label = eventTypeLabel(event.type);
  return event.cameraName ? `${label} · ${event.cameraName}` : label;
}

export function isCriticalAlert(event: Pick<WatchEvent, "type" | "severity">): boolean {
  const type = event.type.trim().toLowerCase();
  const severity = event.severity.trim().toLowerCase();
  if (severity === "critical" || severity === "high") return true;
  return CRITICAL_TYPES.has(type);
}

export function suppressedReasonLabel(reason: WatchSuppressedReason | string): string {
  if (reason === "paused") return "Paused for cleaning";
  if (reason === "quieted") return "Quieted (normal movement)";
  if (reason === "rolled_up") return "Grouped with earlier alert";
  if (reason === "watch_mode") return "Just watch mode";
  return "";
}

/** App clock (Utah), not the camera overlay clock. */
export function formatAlertClock(iso: string): string {
  return iso ? fmtTime(iso) : "";
}

export function rollupCopy(event: Pick<WatchEvent, "rollupCount" | "rollupSince" | "at" | "createdAt">): string {
  if (event.rollupCount <= 1) return "";
  const since = formatAlertClock(event.rollupSince || event.at || event.createdAt);
  return since ? `x ${event.rollupCount} since ${since}` : `x ${event.rollupCount}`;
}

export function pauseStripCopy(pausedUntil: string): string {
  const until = formatAlertClock(pausedUntil);
  return until ? `Cleaning: alerts paused until ${until}` : "Cleaning: alerts paused";
}

export function isPauseLive(pausedUntil: string | null | undefined, now = Date.now()): boolean {
  if (!pausedUntil) return false;
  const at = Date.parse(pausedUntil);
  return Number.isFinite(at) && at > now;
}

export function actionFeedback(
  action: "cleaning" | "normal" | "real",
  event: Pick<WatchEvent, "type" | "cameraName">,
  result: { pausedUntil?: string | null; quietUntil?: string | null },
): string {
  const camera = event.cameraName || "this stall";
  if (action === "normal") {
    const until = result.quietUntil ? formatAlertClock(result.quietUntil) : "";
    return until ? `Quiet on ${camera} ${eventTypeWord(event.type)} until ${until}` : `Quiet on ${camera} ${eventTypeWord(event.type)}`;
  }
  if (action === "cleaning") {
    const until = result.pausedUntil ? formatAlertClock(result.pausedUntil) : "";
    return until ? `${camera} paused until ${until}` : `${camera} paused`;
  }
  return `${camera}: you're on it`;
}

export function clearAllCopy(cleared: number, skipped: number): string {
  return `${cleared} cleared, ${skipped} serious alerts still need you`;
}
