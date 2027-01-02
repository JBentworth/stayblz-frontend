export type CameraStatus = "live" | "offline" | "test";

export type BarnCamera = {
  id: string;
  name: string;
  hasMain: boolean;
  hasSnapshot: boolean;
  status: CameraStatus;
  isTest: boolean;
  playbackPath: string;
  mainPlaybackPath: string;
  snapshotPath: string;
  pausedUntil: string | null;
  pausedBy: string | null;
};

export type CameraToken = {
  token: string;
  expiresAt: string;
  playbackPath: string;
};

export type CameraBadge = "LIVE" | "Offline" | "TEST FEED";

export type WatchInvite = {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: string;
  link: string;
  acceptedUserId: string;
  invitedUserId: string;
  createdAt: string;
  acceptedAt: string;
};

export type WatchAccessPerson = {
  id: string;
  name: string;
  role: string;
};

export type WatchPersonStatus = "none" | "invited" | "viewer" | "member";

export type WatchSearchPerson = {
  id: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  status: WatchPersonStatus;
  canInvite: boolean;
};

export type WatchInviteTargetBarn = {
  barnId: string;
  barnName: string;
  role: "owner" | "manager";
  status: WatchPersonStatus;
  canInvite: boolean;
  inviteId: string;
};

export type WatchInviteTargets = {
  user: { id: string; displayName: string; handle: string; avatarUrl: string } | null;
  barns: WatchInviteTargetBarn[];
};

export type WatchMemberInviteCreated = {
  id: string;
  userId: string;
  name: string;
  status: string;
  invitePath: string;
  emailSent: boolean;
  smsSent: boolean;
  notified: boolean;
};

export type WatchMemberInvitePreview = {
  id: string;
  barnId: string;
  barnName: string;
  inviterName: string;
  status: string;
};

export type WatchViewer = {
  id: string;
  name: string;
  email: string;
  phone: string;
  acceptedAt: string;
  sourceInviteId: string;
};

export type WatchInviteList = {
  owner: WatchAccessPerson | null;
  managers: WatchAccessPerson[];
  viewers: WatchViewer[];
  invites: WatchInvite[];
};

export type WatchInviteCreated = {
  id: string;
  link: string;
  sent: { email: boolean; sms: boolean };
};

export type WatchAlerts = {
  inApp: boolean;
  sms: boolean;
  email: boolean;
  call: boolean;
};

export type WatchOnCall = {
  userIds: string[];
};

export type WatchFeedback = "" | "real" | "false_alarm" | "missed";
export type FalseAlarmReason = "" | "chores" | "person" | "animal" | "lighting" | "other";
export type WatchAlertAction = "" | "cleaning" | "normal" | "real" | "clear_all";
export type WatchSuppressedReason = "" | "paused" | "quieted" | "rolled_up" | "watch_mode";
export type PauseMinutes = 15 | 30 | 60;
/** Empty when the backend has not sent snapshotStatus yet. */
export type WatchSnapshotStatus = "" | "available" | "offline" | "none";

export type WatchEvent = {
  id: string;
  message: string;
  title: string;
  cameraId: string;
  cameraName: string;
  type: string;
  severity: string;
  createdAt: string;
  at: string;
  timezone: string;
  acknowledged: boolean;
  acknowledgedBy: string;
  clipUrl: string;
  snapshotUrl: string;
  snapshotPath: string;
  hasSnapshot: boolean;
  snapshotStatus: WatchSnapshotStatus;
  feedback: WatchFeedback;
  feedbackReason: FalseAlarmReason;
  action: WatchAlertAction;
  actionBy: string;
  actionAt: string;
  suppressedReason: WatchSuppressedReason;
  rollupCount: number;
  rollupSince: string;
  rollupParentId: string;
  rollupLabel: string;
};

export type AlertActionResult = {
  eventId: string;
  cameraId: string;
  type: string;
  action: Exclude<WatchAlertAction, "" | "clear_all">;
  actionBy: string;
  actionAt: string;
  acknowledged: boolean;
  pausedUntil: string | null;
  pausedBy: string | null;
  quietUntil: string | null;
  quietTapCount: number;
};

export type ClearAllResult = {
  cleared: string[];
  skippedCritical: string[];
  cameraId: string | null;
};

export type CameraPause = {
  cameraId: string;
  pausedUntil: string | null;
  pausedBy: string | null;
  minutes?: PauseMinutes;
};

export type CameraTraining = {
  cameraId: string;
  cameraName: string;
  timezone: string;
  learned: string;
  resetAt: string;
};

export type MonitorMode = "watch" | "foaling" | "security" | "vet_alert";
export type CameraModeState =
  | { status: "loading" }
  | { status: "ready"; mode: MonitorMode }
  | { status: "error"; message: string };
export type MonitorSensitivity = "low" | "med" | "high";

export type MonitorWindow = {
  weekday: number;
  start: string;
  end: string;
};

export type MonitorZone = {
  include: boolean;
  points: { x: number; y: number }[];
};

export type CameraMonitoring = {
  mode: MonitorMode;
  sensitivity: MonitorSensitivity;
  threshold: number;
  timezone: string;
  schedule: "always" | { windows: MonitorWindow[] };
  zones: MonitorZone[];
  recipients: string[] | null;
};

export type StreamQuality = "sub" | "main";
export type GridLayout = 1 | 4 | 9 | 16;

export type WatchInvitePreview = {
  valid: boolean;
  barnId: string;
  barnName: string;
  inviterName: string;
  status: string;
  cameraId: string;
};

export type WatchInviteAccepted = {
  barnId: string;
  livePath: string;
  access: string;
};

export type PairingCode = {
  code: string;
  expiresAt: string;
};

export type WatchDevice = {
  id: string;
  name: string;
  hwInfo: Record<string, unknown>;
  pairedAt: string;
  lastSeenAt: string;
  online: boolean;
};

export type DiscoveredCamera = {
  id: string;
  name: string;
  needsCredentials: boolean;
};

export type WatchFeedbackResult = {
  eventId: string;
  label: Exclude<WatchFeedback, "">;
  note: string;
  threshold: number;
  cameraId: string;
  reason: FalseAlarmReason;
  learned: string;
};
