export type WatchMode = "foaling" | "sick_colic" | "stall_safety" | "training" | "custom" | "off";
export type CameraStatus = "live" | "watching" | "offline" | "snapshot" | "alerting";
export type AccessRole = "co_owner" | "trainer" | "vet" | "foaling_manager";
export type AccessLevel = "view" | "alert";
export type ConnectionType = "barn_bridge" | "spare_phone" | "snapshot_upload";
export type CameraFilter = "all" | "cable" | "wifi" | "no_wifi";

export type LinkedHorse = {
  id: string;
  name: string;
  horseId?: string;
  barnHorseId?: string;
};

export type BarnCamera = {
  id: string;
  name: string;
  stallLabel: string;
  brand: string;
  model: string;
  connectionType: ConnectionType | string;
  status: CameraStatus | string;
  watchMode: WatchMode | string;
  customWatchPrompt: string;
  sampleIntervalSec: number;
  horses: LinkedHorse[];
  unackedAlertCount: number;
  lastFrameAt: string | null;
  lastFrameUrl: string | null;
  live: boolean;
  snapshotOnly: boolean;
  spareUrl: string | null;
  uploadToken: string | null;
  uploadUrl: string | null;
};

export type BarnEvent = {
  id: string;
  cameraId: string;
  horseName: string;
  summary: string;
  watchMode: string;
  snapshotUrl: string | null;
  acknowledgedAt: string | null;
  createdAt: string;
  urgent: boolean;
};

export type CameraAccess = {
  id: string;
  name: string;
  email: string;
  granteeRole: AccessRole | string;
  level: AccessLevel | string;
};

export type BarnBridge = {
  id: string;
  name: string;
  pairingCode: string;
  online: boolean;
  discoveredCameras: FoundCamera[];
};

export type FoundCamera = {
  id: string;
  name: string;
  brand: string;
  model: string;
};

export type PlaybackToken = {
  hlsUrl: string;
  snapshotUrl: string;
  expiresAt: string;
};

export type CompatibleCamera = {
  id: string;
  name: string;
  badge: string;
  price: string;
  amazonUrl: string;
  filter: Exclude<CameraFilter, "all">;
  connection: string;
  nightVision: string;
  barnProof: string;
  setupSteps: string[];
};

export type CameraWrite = {
  name: string;
  stallLabel?: string;
  brand?: string;
  model?: string;
  connectionType: ConnectionType;
  horseIds?: string[];
  watchMode?: WatchMode | string;
  customWatchPrompt?: string;
  sampleIntervalSec?: number;
  pairingCode?: string;
  username?: string;
  password?: string;
  cameraAddress?: string;
};

export type BarnHorseOption = {
  id: string;
  name: string;
};
