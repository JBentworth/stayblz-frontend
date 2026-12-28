import { COMPATIBLE_CAMERAS } from "./catalog";
import { clampSampleSeconds } from "./copy";
import type {
  BarnBridge,
  BarnCamera,
  BarnEvent,
  CameraAccess,
  CompatibleCamera,
  FoundCamera,
  LinkedHorse,
  PlaybackToken,
  WatchMode,
} from "./types";

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function str(value: unknown, fallback = "") {
  return typeof value === "string" ? value : value == null ? fallback : String(value);
}

function num(value: unknown, fallback = 0) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function bool(value: unknown) {
  return value === true || value === "true" || value === "on" || value === 1;
}

function pick(row: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    if (row[key] != null && row[key] !== "") return row[key];
  }
  return undefined;
}

export function parseWatchMode(value: unknown): WatchMode {
  const raw = str(value).toLowerCase().replace(/[\s/-]+/g, "_");
  if (raw === "foaling" || raw === "foaling_watch" || raw === "overnight") return "foaling";
  if (raw === "sick_colic" || raw === "sick" || raw === "colic" || raw === "sick_/_colic") return "sick_colic";
  if (raw === "stall_safety" || raw === "cast" || raw === "safety") return "stall_safety";
  if (raw === "training_paddock" || raw === "training" || raw === "paddock") return "training_paddock";
  if (raw === "custom") return "custom";
  return "off";
}

function parseHorse(value: unknown): LinkedHorse | null {
  const row = rec(value);
  const id = str(pick(row, "id", "horseId", "horse_id", "memberHorseId"));
  const name = str(pick(row, "name", "horseName", "horse_name"), "Horse");
  if (!id && !name) return null;
  return { id: id || name, name };
}

export function parseCamera(value: unknown): BarnCamera | null {
  const row = rec(value);
  const id = str(pick(row, "id", "cameraId", "camera_id"));
  if (!id) return null;
  const horsesRaw = pick(row, "horses", "linkedHorses", "linked_horses");
  const horses = Array.isArray(horsesRaw) ? horsesRaw.map(parseHorse).filter((item): item is LinkedHorse => !!item) : [];
  const singleId = str(pick(row, "horseId", "horse_id", "mareId", "mare_id"));
  const singleName = str(pick(row, "horseName", "horse_name", "mareName", "mare_name"));
  if (singleId && !horses.some((horse) => horse.id === singleId)) {
    horses.push({ id: singleId, name: singleName || "Horse" });
  }
  const status = str(pick(row, "status"), "offline");
  const snapshotOnly = bool(pick(row, "snapshotOnly", "snapshot_only")) || str(pick(row, "path", "brand")) === "spare_phone" || str(pick(row, "path")) === "reolink_snapshots";
  const liveFlag = pick(row, "live", "isLive", "is_live");
  const live = snapshotOnly
    ? false
    : liveFlag == null
      ? status === "live" || status === "watching" || status === "alerting"
      : bool(liveFlag);
  return {
    id,
    name: str(pick(row, "name"), "Stall camera"),
    stallLabel: str(pick(row, "stallLabel", "stall_label", "stall"), ""),
    brand: str(pick(row, "brand"), ""),
    model: str(pick(row, "model"), ""),
    path: str(pick(row, "path", "setupPath", "setup_path"), ""),
    status: live && status === "offline" ? "live" : status,
    watchMode: parseWatchMode(pick(row, "watchMode", "watch_mode", "aiWatchMode", "ai_watch_mode")),
    customPrompt: str(pick(row, "customPrompt", "custom_prompt"), ""),
    sampleSeconds: clampSampleSeconds(num(pick(row, "sampleSeconds", "sample_seconds", "pollIntervalSeconds", "poll_interval_seconds"), 45)),
    horses,
    unackedCount: num(pick(row, "unackedCount", "unacked_count", "unacknowledged"), 0),
    lastFrameAt: str(pick(row, "lastFrameAt", "last_frame_at"), "") || null,
    lastSnapshotUrl: str(pick(row, "lastSnapshotUrl", "last_snapshot_url", "snapshotUrl", "snapshot_url"), "") || null,
    live: live && status !== "offline",
    snapshotOnly,
    spareUrl: str(pick(row, "spareUrl", "spare_url"), "") || null,
  };
}

export function parseCameras(body: unknown): BarnCamera[] {
  const row = rec(body);
  const list = Array.isArray(body) ? body : Array.isArray(row.cameras) ? row.cameras : [];
  return list.map(parseCamera).filter((item): item is BarnCamera => !!item);
}

export function parseEvent(value: unknown): BarnEvent | null {
  const row = rec(value);
  const id = str(pick(row, "id", "eventId", "event_id"));
  if (!id) return null;
  const severity = str(pick(row, "severity"), "");
  return {
    id,
    cameraId: str(pick(row, "cameraId", "camera_id")),
    horseName: str(pick(row, "horseName", "horse_name", "mareName", "mare_name"), ""),
    summary: str(pick(row, "summary", "message"), "Stayblz noticed something in the stall."),
    watchMode: parseWatchMode(pick(row, "watchMode", "watch_mode")),
    snapshotUrl: str(pick(row, "snapshotUrl", "snapshot_url", "frameUrl", "frame_url"), "") || null,
    acknowledgedAt: str(pick(row, "acknowledgedAt", "acknowledged_at"), "") || null,
    createdAt: str(pick(row, "createdAt", "created_at"), ""),
    urgent: bool(pick(row, "urgent")) || severity === "urgent" || severity === "critical",
  };
}

export function parseEvents(body: unknown): BarnEvent[] {
  const row = rec(body);
  const list = Array.isArray(body) ? body : Array.isArray(row.events) ? row.events : [];
  return list.map(parseEvent).filter((item): item is BarnEvent => !!item);
}

export function parseAccess(value: unknown): CameraAccess | null {
  const row = rec(value);
  const id = str(pick(row, "id", "accessId", "access_id", "userId", "user_id"));
  if (!id) return null;
  return {
    id,
    name: str(pick(row, "name", "displayName", "display_name"), "Barn helper"),
    email: str(pick(row, "email"), ""),
    role: str(pick(row, "role"), "trainer"),
    level: str(pick(row, "level", "access"), "view"),
  };
}

export function parseAccessList(body: unknown): CameraAccess[] {
  const row = rec(body);
  const list = Array.isArray(body) ? body : Array.isArray(row.access) ? row.access : Array.isArray(row.grants) ? row.grants : [];
  return list.map(parseAccess).filter((item): item is CameraAccess => !!item);
}

function parseFound(value: unknown): FoundCamera | null {
  const row = rec(value);
  const id = str(pick(row, "id", "cameraId"), str(pick(row, "name")));
  if (!id) return null;
  return {
    id,
    name: str(pick(row, "name"), "Barn camera"),
    brand: str(pick(row, "brand"), ""),
    model: str(pick(row, "model"), ""),
  };
}

export function parseBridge(value: unknown): BarnBridge | null {
  const row = rec(value);
  const id = str(pick(row, "id", "bridgeId", "bridge_id"));
  if (!id) return null;
  const found = pick(row, "foundCameras", "found_cameras", "cameras");
  return {
    id,
    name: str(pick(row, "name"), "Stayblz Barn Box"),
    pairingCode: str(pick(row, "pairingCode", "pairing_code"), ""),
    online: bool(pick(row, "online", "isOnline")) || str(pick(row, "status")) === "online",
    foundCameras: Array.isArray(found) ? found.map(parseFound).filter((item): item is FoundCamera => !!item) : [],
  };
}

export function parseBridges(body: unknown): BarnBridge[] {
  const row = rec(body);
  const list = Array.isArray(body) ? body : Array.isArray(row.bridges) ? row.bridges : [];
  return list.map(parseBridge).filter((item): item is BarnBridge => !!item);
}

export function parsePlayback(body: unknown): PlaybackToken {
  const row = rec(body);
  return {
    hlsUrl: str(pick(row, "hls_url", "hlsUrl", "liveUrl", "live_url")),
    snapshotUrl: str(pick(row, "snapshot_url", "snapshotUrl")),
    expiresAt: str(pick(row, "expires_at", "expiresAt")),
  };
}

function parseCompatible(value: unknown): CompatibleCamera | null {
  const row = rec(value);
  const id = str(pick(row, "id"));
  const amazonUrl = str(pick(row, "amazonUrl", "amazon_url", "url"));
  const name = str(pick(row, "name"));
  if (!id || !name) return null;
  const fallback = COMPATIBLE_CAMERAS.find((item) => item.id === id);
  const filterRaw = str(pick(row, "filter", "category"), fallback?.filter ?? "wifi");
  const filter = filterRaw === "cable" || filterRaw === "poe" || filterRaw === "wired" ? "cable" : filterRaw === "no_wifi" || filterRaw === "lte" ? "no_wifi" : "wifi";
  return {
    id,
    name,
    badge: str(pick(row, "badge"), fallback?.badge ?? "Barn camera"),
    price: str(pick(row, "price", "priceRange", "price_range"), fallback?.price ?? ""),
    amazonUrl: amazonUrl || fallback?.amazonUrl || "",
    filter,
    connection: str(pick(row, "connection", "connectionType"), fallback?.connection ?? ""),
    nightVision: str(pick(row, "nightVision", "night_vision"), fallback?.nightVision ?? "Great night vision for dark stalls"),
    barnProof: str(pick(row, "barnProof", "weatherRating", "weather_rating"), fallback?.barnProof ?? "Dust & barn-proof"),
    setupSteps: Array.isArray(row.setupSteps) ? row.setupSteps.map((step) => str(step)).filter(Boolean) : fallback?.setupSteps ?? [],
  };
}

export function parseCompatibleCameras(body: unknown): { cameras: CompatibleCamera[]; incompatible: string[] } {
  const row = rec(body);
  const list = Array.isArray(row.cameras) ? row.cameras : Array.isArray(body) ? body : [];
  const cameras = list.map(parseCompatible).filter((item): item is CompatibleCamera => !!item);
  const incompatibleRaw = pick(row, "incompatible", "wontWork", "wont_work");
  const incompatible = Array.isArray(incompatibleRaw) ? incompatibleRaw.map((item) => str(item)).filter(Boolean) : [];
  return {
    cameras: cameras.length ? cameras : COMPATIBLE_CAMERAS,
    incompatible,
  };
}

export function cameraMatchesHorse(camera: BarnCamera, horseId: string, horseName?: string) {
  if (!horseId && !horseName) return false;
  return camera.horses.some((horse) => horse.id === horseId || (!!horseName && horse.name.toLowerCase() === horseName.toLowerCase()));
}
