export type WatchMode = "foaling" | "sick_colic" | "stall_safety" | "training_paddock" | "custom" | "off";
export type CameraStatus = "live" | "watching" | "offline" | "snapshot" | "alerting";
export type AccessRole = "co_owner" | "trainer" | "vet" | "foaling_staff";
export type AccessLevel = "view" | "alert";
export type CameraPath = "spare_phone" | "barn_box" | "reolink_snapshots";
export type CameraFilter = "all" | "cable" | "wifi" | "no_wifi";

export type LinkedHorse = {
  id: string;
  name: string;
};

export type BarnCamera = {
  id: string;
  name: string;
  stallLabel: string;
  brand: string;
  model: string;
  path: CameraPath | string;
  status: CameraStatus | string;
  watchMode: WatchMode | string;
  customPrompt: string;
  sampleSeconds: number;
  horses: LinkedHorse[];
  unackedCount: number;
  lastFrameAt: string | null;
  lastSnapshotUrl: string | null;
  live: boolean;
  snapshotOnly: boolean;
  spareUrl: string | null;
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
  role: AccessRole | string;
  level: AccessLevel | string;
};

export type BarnBridge = {
  id: string;
  name: string;
  pairingCode: string;
  online: boolean;
  foundCameras: FoundCamera[];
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
  path?: string;
  horseIds?: string[];
  watchMode?: string;
  customPrompt?: string;
  sampleSeconds?: number;
  pairingCode?: string;
  username?: string;
  password?: string;
  cameraAddress?: string;
  snapshotUpload?: boolean;
};

export type BarnHorseOption = {
  id: string;
  name: string;
};
