import { fmtTime } from "../appTime";
import type { PauseMinutes, WatchEvent, WatchSuppressedReason } from "./types";

export const PAUSE_CHOICES: PauseMinutes[] = [15, 30, 60];
export const DEFAULT_PAUSE_MINUTES: PauseMinutes = 30;

const CRITICAL_TYPES = new Set([
  "foaling",
  "foaling_suspected",
  "mare_down_prolonged",
  "down_long",
  "foal_watch_offline",
  "no_video",
  "offline",
  "test_alert",
]);

export function eventTypeLabel(type: string): string {
  const value = type.trim().toLowerCase();
  if (value === "restless") return "Restless";
  if (value === "up_down" || value === "up-and-down") return "Up and down";
  if (value === "down_long") return "Down a long time";
  if (value === "foal_watch_offline" || value === "no_video" || value === "offline") return "Camera stopped watching";
  if (value === "foaling") return "Foaling";
  if (value === "foaling_suspected") return "Foaling suspected";
  if (value === "mare_down_prolonged") return "Mare down prolonged";
  if (value === "horse_not_visible") return "Horse not in view";
  if (!value) return "Alert";
  return value.replace(/_/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());
}

export function eventTypeWord(type: string): string {
  return eventTypeLabel(type).toLowerCase();
}

export function duringCleaningPause(event: { title?: string; message?: string }): boolean {
  return `${event.title ?? ""} ${event.message ?? ""}`.toLowerCase().includes("during cleaning pause");
}

export function eventHeading(event: { type: string; cameraName: string; title?: string; message?: string }): string {
  const label = eventTypeLabel(event.type);
  const heading = event.cameraName ? `${label} · ${event.cameraName}` : label;
  return duringCleaningPause(event) ? `${heading} · during cleaning pause` : heading;
}

export type AlertGroup = {
  key: string;
  cameraId: string;
  cameraName: string;
  type: string;
  events: WatchEvent[];
};

export function alertGroupKey(event: Pick<WatchEvent, "cameraId" | "cameraName" | "type">): string {
  return `${event.cameraId || event.cameraName}|${event.type}`;
}

export function alertGroupLabel(group: Pick<AlertGroup, "cameraName" | "type" | "events">): string {
  const camera = group.cameraName || "Camera";
  const type = eventTypeLabel(group.type);
  return group.events.length > 1 ? `${camera} · ${type} ×${group.events.length}` : `${camera} · ${type}`;
}

export function alarmsBarLabel(count: number): string {
  return count === 1 ? "1 alarm" : `${count} alarms`;
}

/** Unacked alerts: critical rows stay individual and first; the rest group by camera + type. */
export function groupActiveAlerts(events: WatchEvent[]): { critical: WatchEvent[]; groups: AlertGroup[] } {
  const active = events.filter((row) => !row.acknowledged);
  const critical = active.filter((row) => isCriticalAlert(row));
  const grouped = new Map<string, AlertGroup>();
  for (const event of active) {
    if (isCriticalAlert(event)) continue;
    const key = alertGroupKey(event);
    const current = grouped.get(key);
    if (current) current.events.push(event);
    else grouped.set(key, { key, cameraId: event.cameraId, cameraName: event.cameraName, type: event.type, events: [event] });
  }
  return { critical, groups: [...grouped.values()] };
}

export function isCriticalAlert(event: { type?: string; severity?: string | null }): boolean {
  const type = String(event.type ?? "").trim().toLowerCase();
  const severity = String(event.severity ?? "").trim().toLowerCase();
  if (CRITICAL_TYPES.has(type)) return true;
  return severity === "critical" || severity === "high";
}

export function alertControlErrorMessage(code: string | undefined, fallback: string, alias?: string): string {
  if (code === "barn_watch_pause_invalid") return "Pause minutes must be 15, 30, or 60.";
  if (code === "barn_watch_alert_action_invalid") return "Choose cleaning, normal, or real.";
  if (code === "barn_watch_false_alarm_reason_invalid") return "Choose why this alarm was false.";
  if (code === "barn_watch_staff_only") return "Only this barn's owner, managers, and members can do that.";
  if (
    code === "barn_watch_alert_note_invalid" ||
    code === "barn_watch_false_alarm_note_invalid" ||
    alias === "barn_watch_false_alarm_note_invalid" ||
    alias === "barn_watch_alert_note_invalid"
  ) {
    return "Keep the note to 500 characters.";
  }
  return fallback;
}

export function alertNoteErrorAlias(details: Record<string, unknown> | undefined): string | undefined {
  return typeof details?.alias === "string" ? details.alias : undefined;
}

export const FALSE_ALARM_CHOICES = [
  { id: "horse_standing", label: "Horse is standing" },
  { id: "no_horse", label: "No horse in view" },
  { id: "people_in_stall", label: "People in the stall" },
  { id: "lighting_or_shadow", label: "Lighting or shadow" },
  { id: "other", label: "Something else" },
] as const;

export function falseAlarmReasonLabel(reason: string): string {
  if (reason === "horse_standing") return "horse standing";
  if (reason === "no_horse") return "no horse in view";
  if (reason === "people_in_stall") return "people in the stall";
  if (reason === "lighting_or_shadow" || reason === "lighting") return "lighting or shadow";
  if (reason === "people" || reason === "person") return "people in the stall";
  if (reason === "chores") return "barn chores";
  if (reason === "animal") return "another animal";
  if (reason === "other") return "something else";
  return reason.replace(/_/g, " ");
}

export const FEEDBACK_NOTE_MAX = 500;

/** Trim a feedback note. Empty notes are not sent. The field itself stops at 500 characters. */
export function trimFeedbackNote(value: string): string {
  return value.trim();
}

export function markedFalseCopy(reason: string, note = ""): string {
  const label = falseAlarmReasonLabel(reason);
  const base = label ? `Marked false: ${label}` : "Marked false alarm";
  const trimmed = trimFeedbackNote(note);
  return trimmed ? `${base} — "${trimmed}"` : base;
}

export function historyFeedbackCopy(event: {
  feedback?: string;
  feedbackReason?: string;
  feedbackNote?: string;
  feedbackAction?: string;
  action?: string;
}): string {
  const note = trimFeedbackNote(event.feedbackNote ?? "");
  const action = event.feedbackAction || event.action || "";
  if (event.feedback === "false_alarm" || action === "false_alarm") return markedFalseCopy(event.feedbackReason ?? "", note);
  if (event.feedback === "real" || action === "real") return note ? `Marked real — "${note}"` : event.feedback === "real" ? "Marked real" : "";
  if (action === "cleaning") return note ? `Cleaning — "${note}"` : "";
  if (action === "normal") return note ? `Normal movement — "${note}"` : "";
  if (event.feedback === "missed") return "Marked missed";
  return note ? `"${note}"` : "";
}

export function falseAlarmToast(critical: boolean): string {
  return critical ? "Thanks, marked as false alarm" : "Thanks, marked as false alarm · quiet for 1 hour";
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
  action: "cleaning" | "normal" | "real" | "false_alarm",
  event: Pick<WatchEvent, "type" | "cameraName">,
  result: { pausedUntil?: string | null; quietUntil?: string | null },
): string {
  const camera = event.cameraName || "this stall";
  if (action === "normal") {
    const until = result.quietUntil ? formatAlertClock(result.quietUntil) : "";
    return until ? `Quiet on ${camera} ${eventTypeWord(event.type)} until ${until}` : `Quiet on ${camera} ${eventTypeWord(event.type)}`;
  }
  if (action === "false_alarm") return falseAlarmToast(false);
  if (action === "cleaning") {
    const until = result.pausedUntil ? formatAlertClock(result.pausedUntil) : "";
    return until ? `${camera} paused until ${until}` : `${camera} paused`;
  }
  return `${camera}: you're on it`;
}

export function seriousAlertCopy(count: number): string {
  return count === 1 ? "1 serious alert" : `${count} serious alerts`;
}

export function clearAllCopy(cleared: number, skipped: number): string {
  return `${cleared} cleared, ${seriousAlertCopy(skipped)} still ${skipped === 1 ? "needs" : "need"} you`;
}
