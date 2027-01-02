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
  WatchInviteAccepted,
  WatchOnCall,
  DiscoveredCamera,
  PairingCode,
  WatchDevice,
  WatchViewer,
  WatchFeedback,
  WatchFeedbackResult,
  FalseAlarmReason,
  CameraTraining,
  WatchAlertAction,
  WatchSuppressedReason,
  WatchSnapshotStatus,
  WatchableBarn,
  WatchableBarnCamera,
  CameraCapacity,
  AddedCameraResult,
} from "./types";

const STATUSES = new Set<CameraStatus>(["live", "offline", "test", "pending_capacity"]);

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
      hasMain: bag.hasMain === true,
      hasSnapshot: bag.hasSnapshot === true,
      status,
      isTest: bag.isTest === true || status === "test",
      playbackPath: text(bag.playbackPath),
      mainPlaybackPath: text(bag.mainPlaybackPath),
      snapshotPath: text(bag.snapshotPath),
      pausedUntil: text(bag.pausedUntil) || null,
      pausedBy: text(bag.pausedBy) || null,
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
  return { token, expiresAt, playbackPath: text(bag.playbackPath) };
}

export function cameraBadge(camera: Pick<BarnCamera, "status" | "isTest">): CameraBadge {
  if (camera.status === "pending_capacity") return "Waiting";
  if (camera.status === "offline") return "Offline";
  if (camera.isTest || camera.status === "test") return "TEST FEED";
  return "LIVE";
}

export function cameraCanStream(status: CameraStatus): boolean {
  return status === "live" || status === "test";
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
    status: text(bag.status) || (text(bag.acceptedAt) || text(bag.acceptedUserId) ? "accepted" : "pending"),
    link: text(bag.inviteUrl) || text(bag.copyableLink) || text(bag.link),
    acceptedUserId: text(bag.acceptedUserId),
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
  const invites = inviteRows.map(inviteFrom).filter((row): row is WatchInvite => !!row && row.status !== "revoked");
  const viewerRows = Array.isArray(bag?.viewers) ? bag!.viewers : Array.isArray(bag?.watchers) ? bag!.watchers : [];
  const viewers = viewerRows.map(viewerFrom).filter((row): row is WatchViewer => !!row);
  for (const invite of invites) {
    if (invite.status !== "accepted" || !invite.acceptedUserId) continue;
    if (viewers.some((row) => row.id === invite.acceptedUserId)) continue;
    viewers.push({
      id: invite.acceptedUserId,
      name: invite.name || invite.email || invite.phone || "Viewer",
      email: invite.email,
      phone: invite.phone,
    });
  }
  return { invites, viewers };
}

export function watchInviteCreatedFrom(body: unknown): WatchInviteCreated | null {
  const bag = asRecord(body);
  if (!bag) return null;
  const id = text(bag.id);
  const link = text(bag.copyableLink) || text(bag.inviteUrl) || text(bag.link);
  if (!id || !link) return null;
  const sent = asRecord(bag.sent) ?? {};
  return {
    id,
    link,
    sent: {
      email: sent.email === true || bag.emailSent === true,
      sms: sent.sms === true || bag.smsSent === true,
    },
  };
}

export function watchAlertsFrom(body: unknown): WatchAlerts {
  const bag = asRecord(body) ?? {};
  return {
    inApp: bag.inApp !== false,
    sms: bag.sms !== false,
    email: bag.email !== false,
    call: bag.call !== false,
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

function feedbackFrom(value: unknown): WatchFeedback {
  const label = text(value);
  return label === "real" || label === "false_alarm" || label === "missed" ? label : "";
}

function reasonFrom(value: unknown): FalseAlarmReason {
  const reason = text(value);
  return reason === "chores" || reason === "person" || reason === "animal" || reason === "lighting" || reason === "other" ? reason : "";
}

function alertActionFrom(value: unknown): WatchAlertAction {
  const action = text(value);
  return action === "cleaning" || action === "normal" || action === "real" || action === "clear_all" ? action : "";
}

function suppressedReasonFrom(value: unknown): WatchSuppressedReason {
  const reason = text(value);
  return reason === "paused" || reason === "quieted" || reason === "rolled_up" || reason === "watch_mode" ? reason : "";
}

function snapshotStatusFrom(value: unknown): WatchSnapshotStatus {
  const status = text(value).toLowerCase();
  return status === "available" || status === "offline" || status === "none" ? status : "";
}

export function formatBarnTime(iso: string, timeZone = "America/Denver"): string {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone || "America/Denver",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Denver",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  }
}

export function severityLabel(severity: string): string {
  const value = severity.trim().toLowerCase();
  if (value === "critical" || value === "high") return "Critical";
  if (value === "warning" || value === "warn") return "Warning";
  if (value === "info" || value === "normal") return "Info";
  return severity.trim() || "Alert";
}

function eventMessage(bag: Record<string, unknown>): string {
  const given = text(bag.message) || text(bag.title);
  if (given) return given;
  const cameraName = text(bag.cameraName) || text(bag.camera);
  const type = text(bag.type);
  if (type === "foaling") return cameraName ? `Foaling alarm in ${cameraName}` : "Foaling alarm";
  if (type) return cameraName ? `${type} · ${cameraName}` : type;
  return "Barn Watch alarm";
}

function eventFrom(row: unknown): WatchEvent | null {
  const bag = asRecord(row);
  if (!bag) return null;
  const id = text(bag.id) || text(bag.eventId);
  if (!id) return null;
  const acknowledgedBy = ackName(bag.acknowledgedBy) || ackName(bag.ackedBy) || text(bag.acknowledgedByName);
  const acknowledged = bag.acknowledged === true || bag.acked === true || !!acknowledgedBy || text(bag.status) === "acked";
  const snapshotUrl = text(bag.snapshotUrl) || text(bag.snapshotPath);
  const snapshotPath = text(bag.snapshotPath) || text(bag.snapshotUrl);
  const snapshotStatus = snapshotStatusFrom(bag.snapshotStatus);
  return {
    id,
    message: eventMessage(bag),
    title: text(bag.title),
    cameraId: text(bag.cameraId),
    cameraName: text(bag.cameraName) || text(bag.camera),
    type: text(bag.type),
    severity: text(bag.severity),
    createdAt: text(bag.createdAt) || text(bag.at),
    at: text(bag.at) || text(bag.createdAt),
    timezone: text(bag.timezone) || "America/Denver",
    acknowledged,
    acknowledgedBy,
    clipUrl: text(bag.clipUrl),
    snapshotUrl,
    snapshotPath,
    snapshotStatus,
    hasSnapshot:
      bag.hasSnapshot === true ||
      snapshotStatus === "available" ||
      (!snapshotStatus && Boolean(snapshotPath || snapshotUrl)),
    feedback: feedbackFrom(bag.feedback) || feedbackFrom(bag.label),
    feedbackReason: reasonFrom(bag.feedbackReason) || reasonFrom(bag.reason),
    action: alertActionFrom(bag.action) || alertActionFrom(bag.alertAction),
    actionBy: text(bag.actionBy) || text(bag.alertActionBy),
    actionAt: text(bag.actionAt) || text(bag.alertActionAt),
    suppressedReason: suppressedReasonFrom(bag.suppressedReason),
    rollupCount: Number.isFinite(Number(bag.rollupCount)) ? Math.max(1, Number(bag.rollupCount)) : 1,
    rollupSince: text(bag.rollupSince),
    rollupParentId: text(bag.rollupParentId),
    rollupLabel: text(bag.rollupLabel),
  };
}

const MODES = new Set<MonitorMode>(["watch", "foaling", "security", "vet_alert"]);
const SENS = new Set<MonitorSensitivity>(["low", "med", "high"]);

export const DEFAULT_MONITORING: CameraMonitoring = {
  mode: "watch",
  sensitivity: "med",
  threshold: 0.65,
  timezone: "America/Denver",
  schedule: "always",
  zones: [],
  recipients: null,
};

function windowFrom(row: unknown): MonitorWindow[] {
  const bag = asRecord(row);
  if (!bag) return [];
  const start = text(bag.start) || "22:00";
  const end = text(bag.end) || "05:00";
  if (Number.isInteger(Number(bag.weekday))) {
    const weekday = Number(bag.weekday);
    return weekday >= 0 && weekday <= 6 ? [{ weekday, start, end }] : [];
  }
  const days = Array.isArray(bag.days) ? bag.days.map((day) => Number(day)).filter((day) => day >= 0 && day <= 6) : [];
  return days.map((weekday) => ({ weekday, start, end }));
}

function zoneFrom(row: unknown): MonitorZone | null {
  const bag = asRecord(row);
  if (!bag) return null;
  const include = bag.include !== false && text(bag.type) !== "exclude";
  const points: { x: number; y: number }[] = [];
  if (Array.isArray(bag.points)) {
    for (const point of bag.points) {
      const pair = Array.isArray(point) ? point : null;
      const rec = asRecord(point);
      const x = Number(pair ? pair[0] : rec?.x);
      const y = Number(pair ? pair[1] : rec?.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      points.push({ x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) });
    }
  }
  return { include, points };
}

export function monitoringFrom(body: unknown): CameraMonitoring {
  const bag = asRecord(body) ?? {};
  const mode = text(bag.mode) as MonitorMode;
  const sensitivity = text(bag.sensitivity) as MonitorSensitivity;
  const scheduleBag = asRecord(bag.schedule);
  const windows = Array.isArray(scheduleBag?.windows)
    ? scheduleBag!.windows.flatMap(windowFrom)
    : Array.isArray(bag.schedule)
      ? []
      : [];
  const always = bag.schedule === "always" || bag.schedule == null || (scheduleBag?.always === true && windows.length === 0);
  const zones = Array.isArray(bag.zones) ? bag.zones.map(zoneFrom).filter((row): row is MonitorZone => !!row) : [];
  const recipients = Array.isArray(bag.recipients) ? bag.recipients.map((id) => text(id)).filter(Boolean) : null;
  const threshold = Number(bag.threshold);
  return {
    mode: MODES.has(mode) ? mode : "watch",
    sensitivity: SENS.has(sensitivity) ? sensitivity : "med",
    threshold: Number.isFinite(threshold) ? threshold : DEFAULT_MONITORING.threshold,
    timezone: text(bag.timezone) || DEFAULT_MONITORING.timezone,
    schedule: always ? "always" : { windows },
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
    const online = item.online === true || text(item.status).toLowerCase() === "online";
    const hwInfo = asRecord(item.hwInfo) ?? {};
    devices.push({
      id,
      name: text(item.name) || "Barn box",
      hwInfo,
      pairedAt: text(item.pairedAt),
      lastSeenAt: text(item.lastSeenAt),
      online,
    });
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
    const battery = item.battery === true;
    cameras.push({
      id,
      name: text(item.name) || text(item.model) || text(item.manufacturer) || "Camera",
      needsCredentials: item.needsCredentials === true,
      battery,
      foalWatchSuitable: item.foalWatchSuitable !== false && !battery,
      added: item.added === true || Boolean(text(item.addedCameraId)),
      addedCameraId: text(item.addedCameraId),
      model: text(item.model),
      manufacturer: text(item.manufacturer),
      recorderId: text(item.recorderId),
      channelNumber: Number.isInteger(Number(item.channelNumber)) ? Number(item.channelNumber) : null,
    });
  }
  return cameras;
}

function watchableCameraFrom(row: unknown): WatchableBarnCamera | null {
  const bag = asRecord(row);
  if (!bag) return null;
  const id = text(bag.id);
  const status = text(bag.status).toLowerCase() as CameraStatus;
  if (!id || !STATUSES.has(status)) return null;
  const mode = text(bag.mode) as MonitorMode;
  return {
    id,
    name: text(bag.name) || "Camera",
    mode: MODES.has(mode) ? mode : "watch",
    status,
    thumbnailPath: text(bag.thumbnailPath),
  };
}

/** GET /api/me/barn-watch/barns. Null when the body is not a barns list. */
export function watchableBarnsFrom(body: unknown): WatchableBarn[] | null {
  const bag = asRecord(body);
  const rows = Array.isArray(body) ? body : Array.isArray(bag?.barns) ? bag!.barns : null;
  if (!rows) return null;
  const barns: WatchableBarn[] = [];
  for (const row of rows) {
    const item = asRecord(row);
    if (!item) continue;
    const id = text(item.id);
    if (!id) continue;
    const cameras = Array.isArray(item.cameras)
      ? item.cameras.map(watchableCameraFrom).filter((camera): camera is WatchableBarnCamera => !!camera)
      : [];
    const alerts = asRecord(item.alerts) ?? {};
    barns.push({
      id,
      name: text(item.name) || "Barn",
      cameras,
      alerts: {
        active: Number.isFinite(Number(alerts.active)) ? Math.max(0, Number(alerts.active)) : 0,
        recent: Number.isFinite(Number(alerts.recent)) ? Math.max(0, Number(alerts.recent)) : 0,
      },
    });
  }
  return barns;
}

export function cameraCapacityFrom(body: unknown): CameraCapacity | null {
  const bag = asRecord(body);
  if (!bag) return null;
  const barnId = text(bag.barnId);
  if (!barnId) return null;
  const maxRaw = bag.maxStreams;
  const maxStreams = maxRaw == null || maxRaw === "" ? null : Number(maxRaw);
  const remainingRaw = bag.remaining;
  const remaining = remainingRaw == null || remainingRaw === "" ? null : Number(remainingRaw);
  const pending = Array.isArray(bag.pending)
    ? bag.pending
        .map((row) => {
          const item = asRecord(row);
          const id = text(item?.id);
          if (!id) return null;
          return { id, name: text(item?.name) || "Camera", status: text(item?.status) || "pending_capacity" };
        })
        .filter((row): row is { id: string; name: string; status: string } => !!row)
    : [];
  const notices = Array.isArray(bag.notices)
    ? bag.notices
        .map((row) => {
          const item = asRecord(row);
          const message = text(item?.message);
          if (!message) return null;
          return { id: text(item?.id) || message, cameraId: text(item?.cameraId), message };
        })
        .filter((row): row is { id: string; cameraId: string; message: string } => !!row)
    : [];
  return {
    barnId,
    maxStreams: maxStreams != null && Number.isFinite(maxStreams) ? maxStreams : null,
    usedStreams: Number.isFinite(Number(bag.usedStreams)) ? Number(bag.usedStreams) : 0,
    remaining: remaining != null && Number.isFinite(remaining) ? remaining : null,
    pending,
    notices,
  };
}

export function addedCameraFrom(body: unknown): AddedCameraResult | null {
  const bag = asRecord(body);
  if (!bag) return null;
  const id = text(bag.id);
  if (!id) return null;
  const mode = text(bag.mode) as MonitorMode;
  const status = text(bag.status).toLowerCase() as CameraStatus;
  return {
    id,
    name: text(bag.name) || "Camera",
    mode: MODES.has(mode) ? mode : "watch",
    status: STATUSES.has(status) ? status : "live",
  };
}

export function capacityLine(capacity: CameraCapacity): string {
  if (capacity.maxStreams == null) {
    return `${capacity.usedStreams} camera stream${capacity.usedStreams === 1 ? "" : "s"} in use. No stream limit is set.`;
  }
  const remaining = capacity.remaining ?? Math.max(0, capacity.maxStreams - capacity.usedStreams);
  return `${capacity.usedStreams} of ${capacity.maxStreams} camera streams in use. ${remaining} remaining.`;
}

export const BATTERY_FOAL_WATCH_MESSAGE = "Battery cameras can't do foal watch.";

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
  const status = text(bag.status);
  const valid = status ? status === "pending" || status === "accepted" : bag.valid !== false && (!!barnName || !!barnId || bag.valid === true);
  return {
    valid,
    barnId,
    barnName: barnName || "this barn",
    inviterName: text(bag.inviterName),
    status: status || (valid ? "pending" : "expired"),
    cameraId: text(bag.cameraId),
  };
}

export function watchInviteAcceptedFrom(body: unknown): WatchInviteAccepted | null {
  const bag = asRecord(body);
  if (!bag) return null;
  const barnId = text(bag.barnId);
  const livePath = text(bag.livePath);
  if (!barnId && !livePath) return null;
  return { barnId, livePath, access: text(bag.access) || "viewer" };
}

export function watchFeedbackFrom(body: unknown): WatchFeedbackResult | null {
  const bag = asRecord(body);
  if (!bag) return null;
  const label = feedbackFrom(bag.label);
  if (!label) return null;
  const threshold = Number(bag.threshold);
  return {
    eventId: text(bag.eventId),
    label,
    note: text(bag.note),
    threshold: Number.isFinite(threshold) ? threshold : 0,
    cameraId: text(bag.cameraId),
    reason: reasonFrom(bag.reason),
    learned: text(bag.learned),
  };
}

export function cameraTrainingFrom(body: unknown): CameraTraining[] {
  const bag = asRecord(body);
  const rows = Array.isArray(body) ? body : Array.isArray(bag?.cameras) ? bag!.cameras : [];
  const cameras: CameraTraining[] = [];
  for (const row of rows) {
    const item = asRecord(row);
    if (!item) continue;
    const cameraId = text(item.cameraId) || text(item.id);
    if (!cameraId) continue;
    cameras.push({
      cameraId,
      cameraName: text(item.cameraName) || text(item.name),
      timezone: text(item.timezone) || "America/Denver",
      learned: text(item.learned) || "No training changes yet.",
      resetAt: text(item.resetAt),
    });
  }
  return cameras;
}

export function inviteContactLabel(row: { name: string; email: string; phone: string }): string {
  return row.name || row.email || row.phone || "Invite";
}

export function messagingConfigured(sent: { email: boolean; sms: boolean }): boolean {
  return sent.email || sent.sms;
}
