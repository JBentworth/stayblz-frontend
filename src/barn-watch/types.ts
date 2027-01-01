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
  cameraName: string;
  acknowledged: boolean;
  acknowledgedBy: string;
};

export type WatchInvitePreview = {
  valid: boolean;
  barnId: string;
  barnName: string;
  cameraId: string;
};
