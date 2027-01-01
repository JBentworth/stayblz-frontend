export type CameraStatus = "live" | "offline" | "test";

export type BarnCamera = {
  id: string;
  name: string;
  status: CameraStatus;
  isTest: boolean;
  playbackPath: string;
};

export type CameraToken = {
  token: string;
  expiresAt: string;
};

export type CameraBadge = "LIVE" | "Offline" | "TEST FEED";

export type WatchInvite = {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: string;
  link: string;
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

export type WatchEvent = {
  id: string;
  message: string;
  cameraId: string;
  cameraName: string;
  acknowledged: boolean;
  acknowledgedBy: string;
  clipUrl: string;
  snapshotUrl: string;
  feedback: "" | "real" | "false_alarm";
};

export type MonitorMode = "watch" | "foaling" | "security" | "vet_alert";
export type MonitorSensitivity = "low" | "med" | "high";

export type MonitorWindow = {
  days: number[];
  start: string;
  end: string;
};

export type MonitorZone = {
  type: "include" | "exclude";
  points: [number, number][];
};

export type CameraMonitoring = {
  mode: MonitorMode;
  sensitivity: MonitorSensitivity;
  schedule: { always: boolean; windows: MonitorWindow[] };
  zones: MonitorZone[];
  recipients: string[] | null;
};

export type StreamQuality = "sub" | "main";
export type GridLayout = 1 | 4 | 9 | 16;

export type WatchInvitePreview = {
  valid: boolean;
  barnId: string;
  barnName: string;
  cameraId: string;
};

export type PairingCode = {
  code: string;
  expiresAt: string;
};

export type WatchDevice = {
  id: string;
  name: string;
  status: "online" | "offline";
};

export type DiscoveredCamera = {
  id: string;
  name: string;
  needsCredentials: boolean;
};
