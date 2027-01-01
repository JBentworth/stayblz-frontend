import type { MonitorMode } from "../types";
import type {
  TvAlert,
  TvAlertLevel,
  TvCamera,
  TvClaimApproved,
  TvMare,
  TvOwnerPairing,
  TvOwnerSession,
  TvPairingCreated,
  TvRecentEvent,
  TvSnapshot,
} from "./types";

const MODES = new Set<MonitorMode>(["watch", "foaling", "security", "vet_alert"]);
const STATUSES = new Set(["live", "offline", "test"]);
const LEVELS = new Set<TvAlertLevel>(["critical", "warning", "info"]);

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function bool(value: unknown): boolean {
  return value === true;
}

function mareFrom(value: unknown): TvMare | null {
  const bag = asRecord(value);
  if (!bag) return null;
  const name = text(bag.name);
  if (!name) return null;
  const postureRaw = text(bag.posture);
  const posture =
    postureRaw === "normal" || postureRaw === "watch_closely" || postureRaw === "high_alert" || postureRaw === "post_foaling"
      ? postureRaw
      : null;
  const check = asRecord(bag.latestCheck);
  return {
    name,
    stallionName: text(bag.stallionName) || null,
    dueDate: text(bag.dueDate) || null,
    daysUntilDue: typeof bag.daysUntilDue === "number" && Number.isFinite(bag.daysUntilDue) ? bag.daysUntilDue : null,
    gestationDay: typeof bag.gestationDay === "number" && Number.isFinite(bag.gestationDay) ? bag.gestationDay : null,
    foalWatchStartDate: text(bag.foalWatchStartDate) || null,
    pregnancyStatus: text(bag.pregnancyStatus) || null,
    posture,
    postureLabel: text(bag.postureLabel) || null,
    latestCheck: check
      ? {
          at: text(check.at),
          alertLevel: text(check.alertLevel) || null,
          signs: Array.isArray(check.signs) ? check.signs.filter((row): row is string => typeof row === "string") : [],
        }
      : null,
  };
}

function cameraFrom(value: unknown): TvCamera | null {
  const bag = asRecord(value);
  if (!bag) return null;
  const id = text(bag.id);
  const mode = text(bag.mode) as MonitorMode;
  const status = text(bag.status).toLowerCase();
  if (!id || !MODES.has(mode) || !STATUSES.has(status)) return null;
  const health = asRecord(bag.health) ?? {};
  return {
    id,
    name: text(bag.name) || "Camera",
    mode,
    status: status as TvCamera["status"],
    hasMain: bool(bag.hasMain),
    hasSnapshot: bool(bag.hasSnapshot),
    isTest: bool(bag.isTest) || status === "test",
    mare: mareFrom(bag.mare),
    health: {
      lastHeartbeatAt: text(health.lastHeartbeatAt) || null,
      videoOk: health.videoOk === true ? true : health.videoOk === false ? false : null,
      stale: bool(health.stale),
      outage: bool(health.outage),
    },
  };
}

function alertFrom(value: unknown): TvAlert | null {
  const bag = asRecord(value);
  if (!bag) return null;
  const id = text(bag.id);
  const cameraId = text(bag.cameraId);
  if (!id || !cameraId) return null;
  const levelRaw = text(bag.level).toLowerCase() as TvAlertLevel;
  return {
    id,
    cameraId,
    cameraName: text(bag.cameraName) || cameraId,
    type: text(bag.type),
    severity: text(bag.severity),
    level: LEVELS.has(levelRaw) ? levelRaw : "info",
    foalingGrade: bag.foalingGrade === true,
    at: text(bag.at),
  };
}

function recentFrom(value: unknown): TvRecentEvent | null {
  const bag = asRecord(value);
  if (!bag) return null;
  const id = text(bag.id);
  if (!id) return null;
  return {
    id,
    cameraId: text(bag.cameraId),
    cameraName: text(bag.cameraName) || "Camera",
    type: text(bag.type),
    at: text(bag.at),
    outcome: text(bag.outcome) || "resolved",
  };
}

export function pairingCreatedFrom(body: unknown): TvPairingCreated | null {
  const bag = asRecord(body);
  if (!bag) return null;
  const pairingId = text(bag.pairingId);
  const code = text(bag.code);
  const displayCode = text(bag.displayCode) || code;
  const claimSecret = text(bag.claimSecret);
  const expiresAt = text(bag.expiresAt);
  if (!pairingId || !code || !claimSecret || !expiresAt) return null;
  const interval = typeof bag.interval === "number" && bag.interval > 0 ? bag.interval : 3;
  return { pairingId, code, displayCode, claimSecret, expiresAt, interval };
}

export function claimApprovedFrom(body: unknown): TvClaimApproved | null {
  const bag = asRecord(body);
  if (!bag || text(bag.status) !== "approved") return null;
  const barnId = text(bag.barnId);
  const display = asRecord(bag.display);
  if (!barnId || !display) return null;
  return {
    status: "approved",
    barnId,
    display: { name: text(display.name) || "Barn TV", expiresAt: text(display.expiresAt) },
  };
}

export function snapshotFrom(body: unknown): TvSnapshot | null {
  const bag = asRecord(body);
  if (!bag) return null;
  const barn = asRecord(bag.barn);
  const display = asRecord(bag.display);
  if (!barn || !display || !Array.isArray(bag.cameras) || !Array.isArray(bag.alerts)) return null;
  const cameras = bag.cameras.map(cameraFrom).filter((row): row is TvCamera => Boolean(row));
  const alerts = bag.alerts.map(alertFrom).filter((row): row is TvAlert => Boolean(row));
  const recent = Array.isArray(bag.recent) ? bag.recent.map(recentFrom).filter((row): row is TvRecentEvent => Boolean(row)) : [];
  return {
    serverTime: text(bag.serverTime),
    timezone: text(bag.timezone) || "America/Denver",
    barn: { name: text(barn.name) || "the barn" },
    display: { name: text(display.name) || "Barn TV", expiresAt: text(display.expiresAt) },
    cameras,
    mare: mareFrom(bag.mare),
    alerts,
    recent,
    partial: Array.isArray(bag.partial) ? bag.partial.filter((row): row is string => typeof row === "string") : [],
  };
}

export function ownerPairingsFrom(body: unknown): TvOwnerPairing[] | null {
  const bag = asRecord(body);
  const list = Array.isArray(bag?.pairings) ? bag!.pairings : Array.isArray(body) ? body : null;
  if (!list) return null;
  const pairings: TvOwnerPairing[] = [];
  for (const row of list) {
    const item = asRecord(row);
    if (!item) continue;
    const id = text(item.id);
    if (!id) continue;
    pairings.push({
      id,
      name: text(item.name) || "Barn TV",
      createdAt: text(item.createdAt),
      expiresAt: text(item.expiresAt),
    });
  }
  return pairings;
}

export function ownerSessionsFrom(body: unknown): TvOwnerSession[] | null {
  const bag = asRecord(body);
  const list = Array.isArray(bag?.sessions) ? bag!.sessions : Array.isArray(body) ? body : null;
  if (!list) return null;
  const sessions: TvOwnerSession[] = [];
  for (const row of list) {
    const item = asRecord(row);
    if (!item) continue;
    const id = text(item.id);
    if (!id) continue;
    sessions.push({
      id,
      name: text(item.name) || "Barn TV",
      createdAt: text(item.createdAt),
      lastSeenAt: text(item.lastSeenAt) || null,
      expiresAt: text(item.expiresAt),
      revokedAt: text(item.revokedAt) || null,
    });
  }
  return sessions;
}

export function barnIdFromPlaybackPath(path: string): string {
  const match = path.match(/^\/api\/barns\/([^/]+)\/cameras\/([^/]+)\//);
  return match?.[1] ? decodeURIComponent(match[1]) : "";
}

export function cameraIdFromPlaybackPath(path: string): string {
  const match = path.match(/^\/api\/barns\/[^/]+\/cameras\/([^/]+)\//);
  return match?.[1] ? decodeURIComponent(match[1]) : "";
}

export function tvCameraTokenPath(cameraId: string): string {
  return `/api/tv/barn-watch/cameras/${encodeURIComponent(cameraId)}/token`;
}

export const TV_APPROVE_EXPIRED_COPY = "That code expired, check the TV for a new one";

export function approveErrorMessage(error: { status?: number; code?: string; message?: string }): string {
  if (error.code === "barn_watch_tv_code_invalid" || error.status === 400) return TV_APPROVE_EXPIRED_COPY;
  return error.message?.trim() || "That pairing code could not be approved.";
}

export function marePanelHidden(partial: string[] | undefined): boolean {
  return Boolean(partial?.includes("mare"));
}
