import type {
  BarnCamera,
  CameraBadge,
  CameraStatus,
  CameraToken,
  WatchAlerts,
  CameraMonitoring,
  MonitorMode,
  MonitorSensitivity,
  MonitorWindow,
  MonitorZone,
  WatchEvent,
  WatchInvite,
  WatchInviteCreated,
  WatchInviteList,
  WatchInvitePreview,
  WatchOnCall,
  DiscoveredCamera,
  PairingCode,
  WatchDevice,
  WatchViewer,
} from "./types";

const STATUSES = new Set<CameraStatus>(["live", "offline", "test"]);

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** GET /cameras is on only when the body is a camera list. `{}` from a stub is not enough. */
export function camerasFrom(body: unknown): BarnCamera[] | null {
  const list = Array.isArray(body)
    ? body
    : Array.isArray(asRecord(body)?.cameras)
      ? (asRecord(body)!.cameras as unknown[])
      : null;
  if (!list) return null;
  const cameras: BarnCamera[] = [];
  for (const row of list) {
    const bag = asRecord(row);
    if (!bag) continue;
    const id = text(bag.id);
    const name = text(bag.name) || "Camera";
    const status = text(bag.status).toLowerCase() as CameraStatus;
    if (!id || !STATUSES.has(status)) continue;
    cameras.push({
      id,
      name,
      status,
      isTest: bag.isTest === true || status === "test",
      playbackPath: text(bag.playbackPath),
    });
  }
  return cameras;
}

export function tokenFrom(body: unknown): CameraToken | null {
  const bag = asRecord(body);
  if (!bag) return null;
  const token = text(bag.token);
  const expiresAt = text(bag.expiresAt);
  if (!token) return null;
  return { token, expiresAt };
}

export function cameraBadge(camera: Pick<BarnCamera, "status" | "isTest">): CameraBadge {
  if (camera.status === "offline") return "Offline";
  if (camera.isTest || camera.status === "test") return "TEST FEED";
  return "LIVE";
}

function inviteFrom(row: unknown): WatchInvite | null {
  const bag = asRecord(row);
  if (!bag) return null;
  const id = text(bag.id);
  if (!id) return null;
  return {
    id,
    name: text(bag.name),
    email: text(bag.email),
    phone: text(bag.phone),
    status: text(bag.status) || "pending",
    link: text(bag.link),
  };
}

function viewerFrom(row: unknown): WatchViewer | null {
  const bag = asRecord(row);
  if (!bag) return null;
  const id = text(bag.id) || text(bag.userId);
  const name = text(bag.name) || text(bag.displayName);
  if (!id && !name) return null;
  return {
    id: id || name,
    name: name || "Viewer",
    email: text(bag.email),
    phone: text(bag.phone),
  };
}

export function watchInvitesFrom(body: unknown): WatchInviteList {
  const bag = asRecord(body);
  const inviteRows = Array.isArray(body)
    ? body
    : Array.isArray(bag?.invites)
      ? bag!.invites
      : Array.isArray(bag?.pending)
        ? bag!.pending
        : [];
  const viewerRows = Array.isArray(bag?.viewers) ? bag!.viewers : Array.isArray(bag?.watchers) ? bag!.watchers : [];
  return {
    invites: inviteRows.map(inviteFrom).filter((row): row is WatchInvite => !!row && row.status !== "revoked"),
    viewers: viewerRows.map(viewerFrom).filter((row): row is WatchViewer => !!row),
  };
}

export function watchInviteCreatedFrom(body: unknown): WatchInviteCreated | null {
  const bag = asRecord(body);
  if (!bag) return null;
  const id = text(bag.id);
  const link = text(bag.link);
  if (!id || !link) return null;
  const sent = asRecord(bag.sent) ?? {};
  return {
    id,
    link,
    sent: { email: sent.email === true, sms: sent.sms === true },
  };
}

export function watchAlertsFrom(body: unknown): WatchAlerts {
  const bag = asRecord(body) ?? {};
  return {
    inApp: bag.inApp !== false,
    sms: bag.sms === true,
    email: bag.email === true,
    call: bag.call === true,
  };
}

export function watchOnCallFrom(body: unknown): WatchOnCall {
  const bag = asRecord(body);
  const rows = Array.isArray(body) ? body : Array.isArray(bag?.userIds) ? bag!.userIds : Array.isArray(bag?.order) ? bag!.order : [];
  const userIds: string[] = [];
  for (const row of rows) {
    const id = typeof row === "string" ? row.trim() : text(asRecord(row)?.id) || text(asRecord(row)?.userId);
    if (id && !userIds.includes(id)) userIds.push(id);
  }
  return { userIds };
}

function ackName(value: unknown): string {
  if (typeof value === "string") return value.trim();
  const bag = asRecord(value);
  return text(bag?.name) || text(bag?.displayName);
}

function eventFrom(row: unknown): WatchEvent | null {
  const bag = asRecord(row);
  if (!bag) return null;
  const id = text(bag.id) || text(bag.eventId);
  if (!id) return null;
  const acknowledgedBy = ackName(bag.acknowledgedBy) || ackName(bag.ackedBy) || text(bag.acknowledgedByName);
  const acknowledged = bag.acknowledged === true || bag.acked === true || !!acknowledgedBy || text(bag.status) === "acked";
  return {
    id,
    message: text(bag.message) || text(bag.title) || "Foaling alarm",
    cameraId: text(bag.cameraId),
    cameraName: text(bag.cameraName) || text(bag.camera),
    acknowledged,
    acknowledgedBy,
    clipUrl: text(bag.clipUrl),
    snapshotUrl: text(bag.snapshotUrl),
    feedback: text(bag.feedback) === "real" || text(bag.feedback) === "false_alarm" ? (text(bag.feedback) as "real" | "false_alarm") : "",
  };
}

const MODES = new Set<MonitorMode>(["watch", "foaling", "security", "vet_alert"]);
const SENS = new Set<MonitorSensitivity>(["low", "med", "high"]);

export const DEFAULT_MONITORING: CameraMonitoring = {
  mode: "watch",
  sensitivity: "med",
  schedule: { always: true, windows: [] },
  zones: [],
  recipients: null,
};

function windowFrom(row: unknown): MonitorWindow | null {
  const bag = asRecord(row);
  if (!bag) return null;
  const days = Array.isArray(bag.days) ? bag.days.map((day) => Number(day)).filter((day) => day >= 0 && day <= 6) : [];
  const start = text(bag.start) || "22:00";
  const end = text(bag.end) || "05:00";
  return { days, start, end };
}

function zoneFrom(row: unknown): MonitorZone | null {
  const bag = asRecord(row);
  if (!bag) return null;
  const type = text(bag.type) === "exclude" ? "exclude" : "include";
  const points: [number, number][] = [];
  if (Array.isArray(bag.points)) {
    for (const point of bag.points) {
      if (!Array.isArray(point) || point.length < 2) continue;
      const x = Number(point[0]);
      const y = Number(point[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      points.push([Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]);
    }
  }
  return { type, points };
}

export function monitoringFrom(body: unknown): CameraMonitoring {
  const bag = asRecord(body) ?? {};
  const mode = text(bag.mode) as MonitorMode;
  const sensitivity = text(bag.sensitivity) as MonitorSensitivity;
  const schedule = asRecord(bag.schedule) ?? {};
  const windows = Array.isArray(schedule.windows) ? schedule.windows.map(windowFrom).filter((row): row is MonitorWindow => !!row) : [];
  const zones = Array.isArray(bag.zones) ? bag.zones.map(zoneFrom).filter((row): row is MonitorZone => !!row) : [];
  const recipients = Array.isArray(bag.recipients) ? bag.recipients.map((id) => text(id)).filter(Boolean) : null;
  return {
    mode: MODES.has(mode) ? mode : "watch",
    sensitivity: SENS.has(sensitivity) ? sensitivity : "med",
    schedule: { always: schedule.always !== false && windows.length === 0 ? true : schedule.always === true, windows },
    zones,
    recipients: bag.recipients === null || bag.recipients === undefined ? null : recipients,
  };
}

export function pairingCodeFrom(body: unknown): PairingCode | null {
  const bag = asRecord(body);
  if (!bag) return null;
  const code = text(bag.code).toUpperCase();
  if (code.length < 6) return null;
  return { code: code.slice(0, 6), expiresAt: text(bag.expiresAt) };
}

export function watchDevicesFrom(body: unknown): WatchDevice[] {
  const bag = asRecord(body);
  const rows = Array.isArray(body) ? body : Array.isArray(bag?.devices) ? bag!.devices : [];
  const devices: WatchDevice[] = [];
  for (const row of rows) {
    const item = asRecord(row);
    if (!item) continue;
    const id = text(item.id) || text(item.deviceId);
    if (!id) continue;
    const status = text(item.status).toLowerCase() === "online" || item.online === true ? "online" : "offline";
    devices.push({ id, name: text(item.name) || "Barn box", status });
  }
  return devices;
}

export function discoveredCamerasFrom(body: unknown): DiscoveredCamera[] {
  const bag = asRecord(body);
  const rows = Array.isArray(body) ? body : Array.isArray(bag?.cameras) ? bag!.cameras : [];
  const cameras: DiscoveredCamera[] = [];
  for (const row of rows) {
    const item = asRecord(row);
    if (!item) continue;
    const id = text(item.id);
    if (!id) continue;
    cameras.push({
      id,
      name: text(item.name) || "Camera",
      needsCredentials: item.needsCredentials === true,
    });
  }
  return cameras;
}

export function modeLabel(mode: MonitorMode): string {
  if (mode === "foaling") return "Foaling";
  if (mode === "security") return "Security";
  if (mode === "vet_alert") return "Vet alert";
  return "Just watch";
}

export function watchEventsFrom(body: unknown): WatchEvent[] {
  const bag = asRecord(body);
  const rows = Array.isArray(body)
    ? body
    : Array.isArray(bag?.events)
      ? bag!.events
      : Array.isArray(bag?.active)
        ? bag!.active
        : bag?.event
          ? [bag.event]
          : [];
  return rows.map(eventFrom).filter((row): row is WatchEvent => !!row);
}

export function watchEventFrom(body: unknown): WatchEvent | null {
  const bag = asRecord(body);
  if (bag?.event) return eventFrom(bag.event);
  return eventFrom(body);
}

export function moveId(ids: string[], id: string, direction: -1 | 1): string[] {
  const index = ids.indexOf(id);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= ids.length) return ids;
  const copy = ids.slice();
  const [row] = copy.splice(index, 1);
  copy.splice(next, 0, row!);
  return copy;
}

export function watchInvitePreviewFrom(body: unknown): WatchInvitePreview {
  const bag = asRecord(body) ?? {};
  const barnName = text(bag.barnName) || text(bag.stableName) || text(bag.name);
  const barnId = text(bag.barnId) || text(bag.stableId);
  return {
    valid: bag.valid !== false && (!!barnName || !!barnId || bag.valid === true),
    barnId,
    barnName: barnName || "this barn",
    cameraId: text(bag.cameraId),
  };
}

export function inviteContactLabel(row: { name: string; email: string; phone: string }): string {
  return row.name || row.email || row.phone || "Invite";
}

export function messagingConfigured(sent: { email: boolean; sms: boolean }): boolean {
  return sent.email || sent.sms;
}
