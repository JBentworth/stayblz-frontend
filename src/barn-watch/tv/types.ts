import type { MonitorMode } from "../types";

export type TvMare = {
  name: string;
  stallionName: string | null;
  dueDate: string | null;
  daysUntilDue: number | null;
  gestationDay: number | null;
  foalWatchStartDate: string | null;
  pregnancyStatus: string | null;
  posture: "normal" | "watch_closely" | "high_alert" | "post_foaling" | null;
  postureLabel: string | null;
  latestCheck: { at: string; alertLevel: string | null; signs: string[] } | null;
};

export type TvCameraHealth = {
  lastHeartbeatAt: string | null;
  videoOk: boolean | null;
  stale: boolean;
  outage: boolean;
};

export type TvCamera = {
  id: string;
  name: string;
  mode: MonitorMode;
  status: "live" | "offline" | "test";
  hasMain: boolean;
  hasSnapshot: boolean;
  isTest: boolean;
  mare: TvMare | null;
  health: TvCameraHealth;
};

export type TvAlertLevel = "critical" | "warning" | "info";

export type TvAlert = {
  id: string;
  cameraId: string;
  cameraName: string;
  type: string;
  severity: string;
  level: TvAlertLevel;
  foalingGrade: boolean;
  at: string;
};

export type TvRecentEvent = {
  id: string;
  cameraId: string;
  cameraName: string;
  type: string;
  at: string;
  outcome: string;
};

export type TvSnapshot = {
  serverTime: string;
  timezone: string;
  barn: { name: string };
  display: { name: string; expiresAt: string };
  cameras: TvCamera[];
  mare: TvMare | null;
  alerts: TvAlert[];
  recent: TvRecentEvent[];
  partial: string[];
};

export type TvPairingCreated = {
  pairingId: string;
  code: string;
  displayCode: string;
  claimSecret: string;
  expiresAt: string;
  interval: number;
};

export type TvClaimApproved = {
  status: "approved";
  barnId: string;
  display: { name: string; expiresAt: string };
};

export type TvOwnerSession = {
  id: string;
  name: string;
  createdAt: string;
  lastSeenAt: string | null;
  expiresAt: string;
  revokedAt: string | null;
};

export type TvStoredSession = {
  paired: true;
  barnId: string;
  displayName: string;
  expiresAt: string;
};

export type TvStoredPairing = {
  pairingId: string;
  claimSecret: string;
  displayCode: string;
  expiresAt: string;
  interval: number;
};
