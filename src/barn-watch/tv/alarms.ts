import type { TvAlert } from "./types";

export const TV_ACK_COPY = "Acknowledge on your phone";
export const TV_SOUND_UNLOCK_COPY = "Press OK / click to turn on alarm sound";
export const MUTE_STORAGE_KEY = "stayblz.barnWatchTv.muted";

/** Foaling-grade critical alarms are the only events that take over and sound. */
export function isFoalingGradeCritical(alert: Pick<TvAlert, "foalingGrade">): boolean {
  return alert.foalingGrade === true;
}

export function criticalAlarms(alerts: TvAlert[]): TvAlert[] {
  return alerts.filter(isFoalingGradeCritical);
}

export function warningAlarms(alerts: TvAlert[]): TvAlert[] {
  return alerts.filter((alert) => !isFoalingGradeCritical(alert) && (alert.level === "warning" || alert.level === "critical"));
}

export function shouldPlayAlarmSound(input: { alerts: TvAlert[]; muted: boolean; unlocked: boolean }): boolean {
  if (!input.unlocked || input.muted) return false;
  return criticalAlarms(input.alerts).length > 0;
}

export function readMutedPreference(storage: Pick<Storage, "getItem"> | null = typeof localStorage === "undefined" ? null : localStorage): boolean {
  try {
    return storage?.getItem(MUTE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeMutedPreference(
  muted: boolean,
  storage: Pick<Storage, "setItem"> | null = typeof localStorage === "undefined" ? null : localStorage,
): void {
  try {
    storage?.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
  } catch {
    /* storage unavailable */
  }
}

export function alertTypeLabel(type: string): string {
  const value = type.trim().toLowerCase();
  if (value === "foaling" || value === "foaling_suspected") return "Possible foaling";
  if (value === "mare_down_prolonged" || value === "down_long") return "Down for a long time";
  if (value === "foal_watch_offline") return "Camera stopped watching";
  if (value === "restless") return "Restless";
  if (value === "up_down") return "Up and down";
  if (value === "camera_offline" || value === "offline") return "Camera offline";
  return type.trim() || "Alert";
}

export function formatAlarmTime(iso: string, timeZone = "America/Denver"): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/** The TV never acknowledges, silences escalation, or writes barn data. */
export function tvDashboardActions(): readonly string[] {
  return ["unlock-sound", "mute", "fullscreen"];
}

export function tvHasAcknowledgeControl(labels: string[]): boolean {
  return labels.some((label) => /acknowledge|ack\b|false alarm|resolve/i.test(label) && !/acknowledge on your phone/i.test(label));
}
