export type CameraBrand =
  | "reolink"
  | "ubiquiti_unifi"
  | "wyze"
  | "tapo"
  | "amcrest"
  | "hikvision_dahua"
  | "axis"
  | "generic_rtsp"
  | "hls"
  | "mjpeg_snapshot"
  | "spare_phone";

export type StreamProtocol = "rtsp" | "hls" | "mjpeg" | "http_snapshot" | "webrtc" | "device_upload";
export type WatchMode = "overnight" | "always_24_7" | "manual";
export type AlertSensitivity = "standard" | "high" | "maximum";
export type CameraStatus = "idle" | "watching" | "alerting" | "offline" | "error";
export type AiState =
  | "calm_standing"
  | "calm_lying"
  | "restless"
  | "early_labor"
  | "active_foaling"
  | "foal_born"
  | "obstructed_or_dark"
  | "empty_stall"
  | "offline";
export type CameraEventType =
  | "routine_check"
  | "restlessness"
  | "prolonged_lying"
  | "early_labor"
  | "active_foaling"
  | "foal_born"
  | "camera_offline"
  | "camera_obstructed"
  | "ai_unavailable"
  | "test_alert";
export type CameraSeverity = "info" | "watch" | "urgent" | "critical";

export type CameraBrandOption = { id: CameraBrand | string; protocol: StreamProtocol | string; label: string };

export type RecommendedCamera = {
  id: string;
  name: string;
  category: string;
  badge: string;
  priceRange: string;
  nightVision: string;
  weatherRating: string;
  why: string;
  connectionType: string;
  brand: CameraBrand | string;
  setupSteps: string[];
};

export type FoalingCamera = {
  id: string;
  mareId: string | null;
  mareName: string | null;
  collarNumber: string | null;
  name: string;
  stallLabel: string | null;
  brand: CameraBrand | string;
  streamProtocol: StreamProtocol | string;
  streamUrl: string | null;
  snapshotUrl: string | null;
  hasCredentials: boolean;
  nightWatchEnabled: boolean;
  watchMode: WatchMode | string;
  watchStartHour: number;
  watchEndHour: number;
  timezone: string;
  pollIntervalSeconds: number;
  alertSensitivity: AlertSensitivity | string;
  alertAllTeam: boolean;
  status: CameraStatus | string;
  consecutiveFailures: number;
  consecutiveLyingMinutes: number;
  lastFrameUrl: string | null;
  lastFrameAt: string | null;
  lastAiState: AiState | string | null;
  lastAiConfidence: number | null;
  lastAiSummary: string | null;
  lastAlertSentAt: string | null;
  lastError: string | null;
};

export type CameraEvent = {
  id: string;
  cameraId: string;
  mareId: string | null;
  mareName: string | null;
  eventType: CameraEventType | string;
  severity: CameraSeverity | string;
  aiState: AiState | string;
  confidence: number | null;
  summary: string;
  indicators: string[];
  frameUrl: string | null;
  alertDispatched: boolean;
  alertRecipientsNotified: number;
  alertChannels: Record<string, unknown>;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  headingToBarn: string | null;
  createdAt: string;
};

export type CameraWrite = {
  name: string;
  stallLabel?: string | null;
  mareId?: string | null;
  brand: string;
  streamUrl?: string | null;
  snapshotUrl?: string | null;
  host?: string;
  port?: string | number;
  username?: string;
  password?: string;
  channel?: string | number;
  path?: string;
  streamProtocol?: string;
  nightWatchEnabled?: boolean;
  watchMode?: string;
  watchStartHour?: number;
  watchEndHour?: number;
  timezone?: string;
  pollIntervalSeconds?: number;
  alertSensitivity?: string;
  alertAllTeam?: boolean;
};

export type CameraDraft = {
  name: string;
  stallLabel: string;
  mareId: string;
  brand: string;
  host: string;
  port: string;
  username: string;
  password: string;
  channel: string;
  path: string;
  streamUrl: string;
  snapshotUrl: string;
  useDirectUrl: boolean;
  nightWatchEnabled: boolean;
  watchMode: WatchMode;
  watchStartHour: number;
  watchEndHour: number;
  timezone: string;
  pollIntervalSeconds: number;
  alertSensitivity: AlertSensitivity;
  alertAllTeam: boolean;
};

export type TestConnectionOk = { ok: true; message: string; bytes: number; mimeType: string; source: string };
export type AnalyzeFrameResult = {
  cameraId: string;
  vision: { ai_state?: string; confidence?: number; summary?: string; indicators?: string[] } | null;
  event: CameraEvent | null;
  alert: unknown;
};
export type AcknowledgeResult = {
  event: CameraEvent;
  acknowledgedBy: string;
  headingToBarn: string;
  message: string;
};
