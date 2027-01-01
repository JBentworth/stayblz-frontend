import type {
  BarnCamera,
  CameraBadge,
  CameraStatus,
  CameraToken,
  WatchAlerts,
  WatchEvent,
  WatchInvite,
  WatchInviteCreated,
  WatchInviteList,
  WatchInvitePreview,
  WatchOnCall,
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
    cameraName: text(bag.cameraName) || text(bag.camera),
    acknowledged,
    acknowledgedBy,
  };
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
