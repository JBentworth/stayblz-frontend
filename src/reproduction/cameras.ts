import { ApiError } from "../api";
import type {
  AiState,
  AlertSensitivity,
  CameraBrand,
  CameraDraft,
  CameraEvent,
  CameraSeverity,
  CameraStatus,
  CameraWrite,
  FoalingCamera,
  WatchMode,
} from "./cameraTypes";

export const CAMERA_TAB_IDS = ["cameras", "foaling-watch", "stall-cameras"] as const;

export const BRAND_CHOICES: { id: CameraBrand; label: string; hint: string }[] = [
  { id: "reolink", label: "Reolink", hint: "Barn Wi-Fi, PoE, or 4G cameras" },
  { id: "tapo", label: "TP-Link Tapo", hint: "Budget indoor stall cameras" },
  { id: "ubiquiti_unifi", label: "UniFi", hint: "Multi-stall UniFi Protect cameras" },
  { id: "wyze", label: "Wyze", hint: "Wyze cameras with RTSP or a bridge" },
  { id: "amcrest", label: "Amcrest", hint: "Amcrest stall or barn cameras" },
  { id: "hikvision_dahua", label: "Hikvision / Dahua", hint: "Common barn NVR cameras" },
  { id: "axis", label: "Axis", hint: "Axis network cameras" },
  { id: "generic_rtsp", label: "Generic RTSP", hint: "Any camera that gives an RTSP link" },
  { id: "hls", label: "HLS stream", hint: "A live HLS camera link" },
  { id: "mjpeg_snapshot", label: "Snapshot / MJPEG", hint: "A camera that serves a still photo" },
  { id: "spare_phone", label: "Spare Phone / iPad Stall Cam", hint: "Zero hardware — use an old phone tonight" },
];

export const AI_STATE_LABEL: Record<string, string> = {
  calm_standing: "Calm standing",
  calm_lying: "Calm lying",
  restless: "Restless",
  early_labor: "Early labor",
  active_foaling: "Active foaling",
  foal_born: "Foal born",
  obstructed_or_dark: "Obstructed/Dark",
  empty_stall: "Empty stall",
  offline: "Offline",
};

export const CAMERA_STATUS_LABEL: Record<string, string> = {
  watching: "Watching",
  alerting: "Alerting",
  offline: "Offline",
  idle: "Idle",
  error: "Offline",
};

export const WATCH_MODE_LABEL: Record<WatchMode, string> = {
  overnight: "Overnight",
  always_24_7: "24/7",
  manual: "Manual",
};

export const SENSITIVITY_LABEL: Record<AlertSensitivity, string> = {
  standard: "Standard",
  high: "High",
  maximum: "Maximum",
};

export const EVENT_TYPE_LABEL: Record<string, string> = {
  routine_check: "Routine check",
  restlessness: "Restless",
  prolonged_lying: "Lying a long time",
  early_labor: "Early labor",
  active_foaling: "Active foaling",
  foal_born: "Foal born",
  camera_offline: "Camera offline",
  camera_obstructed: "Dark or blocked stall",
  ai_unavailable: "AI watch error",
  test_alert: "Test alert",
};

export const INDICATOR_LABEL: Record<string, string> = {
  lateral_recumbency_flat_out: "Lying flat out",
  pacing_or_circling: "Pacing or circling",
  pawing: "Pawing",
  flank_watching: "Watching her flank",
  tail_raised_or_sweating: "Tail raised or sweating",
  water_breaking_or_sac_visible: "Water breaking or sac visible",
  foal_visible: "Foal visible",
};

export function emptyCameraDraft(brand = "reolink"): CameraDraft {
  return {
    name: "",
    stallLabel: "",
    mareId: "",
    brand,
    host: "",
    port: "",
    username: "",
    password: "",
    channel: "",
    path: "",
    streamUrl: "",
    snapshotUrl: "",
    useDirectUrl: brand === "hls" || brand === "generic_rtsp" || brand === "mjpeg_snapshot" || brand === "ubiquiti_unifi",
    nightWatchEnabled: true,
    watchMode: "overnight",
    watchStartHour: 20,
    watchEndHour: 6,
    timezone: "America/Denver",
    pollIntervalSeconds: 45,
    alertSensitivity: "high",
    alertAllTeam: true,
  };
}

export function draftFromCamera(camera: FoalingCamera): CameraDraft {
  return {
    ...emptyCameraDraft(camera.brand),
    name: camera.name,
    stallLabel: camera.stallLabel ?? "",
    mareId: camera.mareId ?? "",
    brand: camera.brand,
    streamUrl: camera.streamUrl ?? "",
    snapshotUrl: camera.snapshotUrl ?? "",
    useDirectUrl: Boolean(camera.streamUrl || camera.snapshotUrl) || camera.brand === "spare_phone",
    nightWatchEnabled: camera.nightWatchEnabled,
    watchMode: (camera.watchMode as WatchMode) || "overnight",
    watchStartHour: camera.watchStartHour ?? 20,
    watchEndHour: camera.watchEndHour ?? 6,
    timezone: camera.timezone || "America/Denver",
    pollIntervalSeconds: camera.pollIntervalSeconds || 45,
    alertSensitivity: (camera.alertSensitivity as AlertSensitivity) || "high",
    alertAllTeam: camera.alertAllTeam !== false,
  };
}

export function formatWatchHour(hour: number) {
  const safe = Number.isInteger(hour) ? ((hour % 24) + 24) % 24 : 0;
  const suffix = safe >= 12 ? "PM" : "AM";
  const twelve = safe % 12 === 0 ? 12 : safe % 12;
  return `${twelve}:00 ${suffix}`;
}

export function watchWindowLabel(startHour: number, endHour: number, timeZone = "MT") {
  return `${formatWatchHour(startHour)} – ${formatWatchHour(endHour)} ${timeZone}`;
}

export function aiStateLabel(state: string | null | undefined) {
  if (!state) return "No reading yet";
  return AI_STATE_LABEL[state] ?? state.replace(/_/g, " ");
}

export function cameraStatusLabel(status: string | null | undefined) {
  if (!status) return "Idle";
  return CAMERA_STATUS_LABEL[status] ?? "Idle";
}

export function indicatorLabel(value: string) {
  return INDICATOR_LABEL[value] ?? value.replace(/_/g, " ");
}

export function isSparePhone(camera: { brand?: string | null; streamProtocol?: string | null }) {
  return camera.brand === "spare_phone" || camera.streamProtocol === "device_upload";
}

export function isUrgentUnacked(event: Pick<CameraEvent, "severity" | "acknowledgedAt">) {
  return (event.severity === "urgent" || event.severity === "critical") && !event.acknowledgedAt;
}

export function urgentUnackedEvents(events: CameraEvent[]) {
  return events.filter(isUrgentUnacked);
}

export function camerasTabFromSearch(params: URLSearchParams) {
  const tab = params.get("tab");
  if (params.get("camera") || params.get("event")) return true;
  return CAMERA_TAB_IDS.includes(tab as (typeof CAMERA_TAB_IDS)[number]);
}

export function clampPollSeconds(value: number) {
  if (!Number.isFinite(value)) return 45;
  return Math.min(600, Math.max(15, Math.round(value)));
}

export function cameraWriteFromDraft(draft: CameraDraft): CameraWrite {
  const spare = draft.brand === "spare_phone";
  const body: CameraWrite = {
    name: draft.name.trim() || draft.stallLabel.trim() || "Stall camera",
    stallLabel: draft.stallLabel.trim() || null,
    mareId: draft.mareId || null,
    brand: draft.brand,
    nightWatchEnabled: draft.nightWatchEnabled,
    watchMode: draft.watchMode,
    watchStartHour: draft.watchStartHour,
    watchEndHour: draft.watchEndHour,
    timezone: draft.timezone || "America/Denver",
    pollIntervalSeconds: clampPollSeconds(draft.pollIntervalSeconds),
    alertSensitivity: draft.alertSensitivity,
    alertAllTeam: draft.alertAllTeam,
  };
  if (spare) {
    body.streamProtocol = "device_upload";
    return body;
  }
  if (draft.useDirectUrl || draft.streamUrl.trim() || draft.snapshotUrl.trim()) {
    if (draft.streamUrl.trim() && !draft.streamUrl.includes("***")) body.streamUrl = draft.streamUrl.trim();
    if (draft.snapshotUrl.trim() && !draft.snapshotUrl.includes("***")) body.snapshotUrl = draft.snapshotUrl.trim();
    if (draft.brand === "hls") body.streamProtocol = "hls";
    if (draft.brand === "mjpeg_snapshot") body.streamProtocol = "http_snapshot";
    return body;
  }
  if (draft.host.trim()) body.host = draft.host.trim();
  if (draft.port.trim()) body.port = draft.port.trim();
  if (draft.username.trim()) body.username = draft.username.trim();
  if (draft.password) body.password = draft.password;
  if (draft.channel.trim()) body.channel = draft.channel.trim();
  if (draft.path.trim()) body.path = draft.path.trim();
  return body;
}

export function cameraSchemaMessage() {
  return "Foaling camera watch isn't ready for this barn yet. Try again shortly, or contact Stayblz support if you need access.";
}

export function cameraUnavailableMessage() {
  return "Foaling camera watch isn't available yet. Try again shortly, or contact Stayblz support if you need access.";
}

export function cameraError(error: unknown, fallback = "The stall camera request failed. Try again.") {
  if (error instanceof ApiError) {
    const troubleshooting = typeof error.details.troubleshooting === "string" ? error.details.troubleshooting.trim() : "";
    const message = error.message || fallback;
    return troubleshooting && !message.includes(troubleshooting) ? `${message} ${troubleshooting}` : message;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function channelSummary(channels: Record<string, unknown> | null | undefined) {
  if (!channels || typeof channels !== "object") return "";
  const names = Object.entries(channels)
    .filter(([, value]) => {
      if (value === true) return true;
      if (typeof value === "number") return value > 0;
      if (value && typeof value === "object" && "sent" in (value as Record<string, unknown>)) {
        return Number((value as { sent?: unknown }).sent) > 0 || (value as { sent?: unknown }).sent === true;
      }
      return Boolean(value);
    })
    .map(([key]) => key.replace(/_/g, " "));
  return names.join(", ");
}

export function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function statusTone(status: string): "ok" | "warn" | "alert" | "idle" {
  if (status === "alerting") return "alert";
  if (status === "offline" || status === "error") return "warn";
  if (status === "watching") return "ok";
  return "idle";
}

export function severityTone(severity: CameraSeverity | string) {
  if (severity === "critical" || severity === "urgent") return "alert";
  if (severity === "watch") return "warn";
  return "idle";
}

export function cameraTitle(camera: Pick<FoalingCamera, "mareName" | "name" | "stallLabel" | "collarNumber">) {
  const mare = camera.mareName?.trim();
  const stall = camera.stallLabel?.trim() || camera.name;
  const collar = camera.collarNumber?.trim();
  if (mare && collar) return `${mare} · Collar ${collar}`;
  if (mare) return mare;
  return stall;
}

export type { AiState, CameraStatus };
