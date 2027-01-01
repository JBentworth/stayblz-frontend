export type CameraStatus = "live" | "offline" | "test";
export type MonitorMode = "watch" | "foaling" | "security" | "vet_alert";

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
  mode?: MonitorMode;
  mareName?: string | null;
  dueDate?: string | null;
  daysUntilDue?: number | null;
  gestationDay?: number | null;
  posture?: string | null;
  mareSummary?: string | null;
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
};

export type WatchViewer = {
  id: string;
  name: string;
  email: string;
  phone: string;
};

export type WatchInviteList = {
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

export type WatchEvent = {
  id: string;
  message: string;
  cameraId: string;
  cameraName: string;
  type: string;
  severity: string;
  createdAt: string;
  acknowledged: boolean;
  acknowledgedBy: string;
  clipUrl: string;
  snapshotUrl: string;
  feedback: WatchFeedback;
};

export type FoalingPosture = "normal" | "watch_closely" | "high_alert" | "post_foaling";

export type MareSigns = {
  waxing?: boolean;
  baggingUp?: boolean;
  udderScore?: number | null;
  tailheadRelaxation?: number | null;
  milkCalciumPpm?: number | null;
  milkPh?: number | null;
  markedHighAlert?: boolean;
};

export type MareWatch = {
  cameraId: string;
  cameraName: string;
  memberHorseId: string | null;
  pregnancyId: string | null;
  mareName: string;
  stallionName: string;
  coverDate: string | null;
  dueDate: string | null;
  dueWindowStart: string | null;
  dueWindowEnd: string | null;
  gestationDay: number | null;
  daysUntilDue: number | null;
  posture: FoalingPosture;
  postureLabel: string;
  summary: string;
  signs: MareSigns;
  previousFoalings: { foaledAt: string | null; foalSex: string; foalColor: string; gestationDays: number | null }[];
  foalingRecordPath: string | null;
  mode: string;
};

export type FoalingPickerMare = {
  source: "foaling_list" | "barn_horse";
  memberHorseId: string;
  pregnancyId: string | null;
  mareName: string;
  stallionName: string;
  coverDate: string | null;
  dueDate: string | null;
  status: string;
};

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
};
