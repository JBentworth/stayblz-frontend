import { api, ApiError } from "../api";
import {
  camerasFrom,
  tokenFrom,
  watchAlertsFrom,
  watchEventFrom,
  watchEventsFrom,
  watchInviteCreatedFrom,
  watchInvitePreviewFrom,
  watchInviteAcceptedFrom,
  watchFeedbackFrom,
  watchInvitesFrom,
  discoveredCamerasFrom,
  monitoringFrom,
  pairingCodeFrom,
  watchDevicesFrom,
  watchOnCallFrom,
} from "./parse";
import type {
  BarnCamera,
  CameraToken,
  WatchAlerts,
  WatchEvent,
  WatchInviteCreated,
  WatchInviteList,
  WatchInvitePreview,
  WatchInviteAccepted,
  WatchFeedback,
  WatchFeedbackResult,
  CameraMonitoring,
  DiscoveredCamera,
  MonitorMode,
  PairingCode,
  WatchDevice,
  WatchOnCall,
  MareWatch,
  FoalingPickerMare,
  MareSigns,
} from "./types";

function barnHeaders(barnId: string) {
  return { "X-Stayblz-Stable": barnId };
}

export async function listBarnCameras(barnId: string, signal?: AbortSignal): Promise<BarnCamera[]> {
  const body = await api.get<unknown>(`/api/barns/${encodeURIComponent(barnId)}/cameras`, {
    signal,
    headers: barnHeaders(barnId),
    cache: "no-store",
  });
  const cameras = camerasFrom(body);
  if (!cameras) throw new ApiError(500, "The camera list could not be read.");
  return cameras;
}

/** True only when /api/features says barnWatch and the cameras endpoint answers 200 with a camera list. */
export async function barnWatchAvailable(barnId: string, signal?: AbortSignal): Promise<boolean> {
  try {
    const { loadFeatures } = await import("../features/flags");
    const flags = await loadFeatures();
    if (!flags.barnWatch) return false;
    const body = await api.get<unknown>(`/api/barns/${encodeURIComponent(barnId)}/cameras`, {
      signal,
      headers: barnHeaders(barnId),
      cache: "no-store",
      background: true,
    });
    return camerasFrom(body) !== null;
  } catch {
    return false;
  }
}

export async function requestCameraToken(barnId: string, cameraId: string, signal?: AbortSignal): Promise<CameraToken> {
  const body = await api.post<unknown>(
    `/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}/token`,
    {},
    { signal, headers: barnHeaders(barnId) },
  );
  const token = tokenFrom(body);
  if (!token) throw new ApiError(500, "The camera token could not be read.");
  return token;
}

export async function listWatchInvites(barnId: string, signal?: AbortSignal): Promise<WatchInviteList> {
  const body = await api.get<unknown>(`/api/barns/${encodeURIComponent(barnId)}/watch-invites`, {
    signal,
    headers: barnHeaders(barnId),
    cache: "no-store",
  });
  return watchInvitesFrom(body);
}

export async function createWatchInvite(
  barnId: string,
  input: { email?: string; phone?: string; name?: string },
): Promise<WatchInviteCreated> {
  const body = await api.post<unknown>(`/api/barns/${encodeURIComponent(barnId)}/watch-invites`, input, {
    headers: barnHeaders(barnId),
  });
  const created = watchInviteCreatedFrom(body);
  if (!created) throw new ApiError(500, "The invite could not be read.");
  return created;
}

export async function revokeWatchInvite(barnId: string, inviteId: string): Promise<void> {
  await api.delete(`/api/barns/${encodeURIComponent(barnId)}/watch-invites/${encodeURIComponent(inviteId)}`, {
    headers: barnHeaders(barnId),
  });
}

export async function getWatchAlerts(barnId: string, signal?: AbortSignal): Promise<WatchAlerts> {
  const body = await api.get<unknown>(`/api/barns/${encodeURIComponent(barnId)}/watch-alerts/me`, {
    signal,
    headers: barnHeaders(barnId),
    cache: "no-store",
  });
  return watchAlertsFrom(body);
}

export async function saveWatchAlerts(barnId: string, alerts: WatchAlerts): Promise<WatchAlerts> {
  const body = await api.put<unknown>(`/api/barns/${encodeURIComponent(barnId)}/watch-alerts/me`, alerts, {
    headers: barnHeaders(barnId),
  });
  return watchAlertsFrom(body ?? alerts);
}

export async function previewWatchInvite(token: string, signal?: AbortSignal): Promise<WatchInvitePreview> {
  try {
    const body = await api.get<unknown>(`/api/public/barn-watch/invites/${encodeURIComponent(token)}`, {
      signal,
      cache: "no-store",
    });
    return watchInvitePreviewFrom(body);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return { valid: false, barnId: "", barnName: "", inviterName: "", status: "expired", cameraId: "" };
    throw error;
  }
}

export async function acceptWatchInvite(token: string): Promise<WatchInviteAccepted> {
  const body = await api.post<unknown>(`/api/barns/watch-invites/${encodeURIComponent(token)}/accept`, {});
  const accepted = watchInviteAcceptedFrom(body);
  if (!accepted) throw new ApiError(500, "The invite accept response could not be read.");
  return accepted;
}

export async function getWatchOnCall(barnId: string, signal?: AbortSignal): Promise<WatchOnCall> {
  const body = await api.get<unknown>(`/api/barns/${encodeURIComponent(barnId)}/watch-oncall`, {
    signal,
    headers: barnHeaders(barnId),
    cache: "no-store",
  });
  return watchOnCallFrom(body);
}

export async function saveWatchOnCall(barnId: string, userIds: string[]): Promise<WatchOnCall> {
  const body = await api.put<unknown>(
    `/api/barns/${encodeURIComponent(barnId)}/watch-oncall`,
    { userIds },
    { headers: barnHeaders(barnId) },
  );
  return watchOnCallFrom(body ?? { userIds });
}

export async function listWatchEvents(barnId: string, signal?: AbortSignal, activeOnly = false): Promise<WatchEvent[]> {
  try {
    const query = activeOnly ? "?active=1" : "";
    const body = await api.get<unknown>(`/api/barns/${encodeURIComponent(barnId)}/watch-events${query}`, {
      signal,
      headers: barnHeaders(barnId),
      cache: "no-store",
      background: true,
    });
    return watchEventsFrom(body);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return [];
    throw error;
  }
}

export async function ackWatchEvent(barnId: string, eventId: string): Promise<{ acknowledged: boolean; eventId: string } | null> {
  const body = await api.post<unknown>(
    `/api/barns/${encodeURIComponent(barnId)}/watch-events/${encodeURIComponent(eventId)}/ack`,
    {},
    { headers: barnHeaders(barnId) },
  );
  const bag = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!bag) return watchEventFrom(body) ? { acknowledged: true, eventId } : null;
  return { acknowledged: bag.acknowledged !== false, eventId: typeof bag.eventId === "string" ? bag.eventId : eventId };
}

export async function getCameraMonitoring(barnId: string, cameraId: string, signal?: AbortSignal): Promise<CameraMonitoring> {
  try {
    const body = await api.get<unknown>(
      `/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}/monitoring`,
      { signal, headers: barnHeaders(barnId), cache: "no-store" },
    );
    return monitoringFrom(body);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return monitoringFrom({});
    throw error;
  }
}

export async function saveCameraMonitoring(barnId: string, cameraId: string, monitoring: CameraMonitoring): Promise<CameraMonitoring> {
  const body = await api.put<unknown>(
    `/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}/monitoring`,
    monitoring,
    { headers: barnHeaders(barnId) },
  );
  return monitoringFrom(body ?? monitoring);
}

export async function sendWatchFeedback(
  barnId: string,
  eventId: string,
  label: Exclude<WatchFeedback, "">,
  note?: string,
): Promise<WatchFeedbackResult | null> {
  const body = await api.post<unknown>(
    `/api/barns/${encodeURIComponent(barnId)}/watch-events/${encodeURIComponent(eventId)}/feedback`,
    { label, ...(note ? { note } : {}) },
    { headers: barnHeaders(barnId) },
  );
  return watchFeedbackFrom(body);
}

export async function requestPairingCode(barnId: string): Promise<PairingCode> {
  const body = await api.post<unknown>(`/api/barns/${encodeURIComponent(barnId)}/watch-devices/pairing-code`, {}, {
    headers: barnHeaders(barnId),
  });
  const parsed = pairingCodeFrom(body);
  if (!parsed) throw new ApiError(500, "The pairing code could not be read.");
  return parsed;
}

export async function listWatchDevices(barnId: string, signal?: AbortSignal): Promise<WatchDevice[]> {
  const body = await api.get<unknown>(`/api/barns/${encodeURIComponent(barnId)}/watch-devices`, {
    signal,
    headers: barnHeaders(barnId),
    cache: "no-store",
  });
  return watchDevicesFrom(body);
}

export async function listDiscoveredCameras(barnId: string, signal?: AbortSignal): Promise<DiscoveredCamera[]> {
  const body = await api.get<unknown>(`/api/barns/${encodeURIComponent(barnId)}/discovered-cameras`, {
    signal,
    headers: barnHeaders(barnId),
    cache: "no-store",
  });
  return discoveredCamerasFrom(body);
}

export async function addDiscoveredCamera(
  barnId: string,
  cameraId: string,
  input: { name: string; mode: MonitorMode; password?: string },
): Promise<void> {
  await api.post(`/api/barns/${encodeURIComponent(barnId)}/discovered-cameras/${encodeURIComponent(cameraId)}/add`, input, {
    headers: barnHeaders(barnId),
  });
}

export async function getWatchFoaling(barnId: string, signal?: AbortSignal): Promise<{ mares: MareWatch[]; cameras: { id: string; name: string; mode: string; mare: MareWatch | null }[] }> {
  const body = await api.get<unknown>(`/api/barns/${encodeURIComponent(barnId)}/watch-foaling`, {
    signal,
    headers: barnHeaders(barnId),
    cache: "no-store",
  });
  const bag = body && typeof body === "object" ? (body as { mares?: MareWatch[]; cameras?: { id: string; name: string; mode: string; mare: MareWatch | null }[] }) : {};
  return { mares: Array.isArray(bag.mares) ? bag.mares : [], cameras: Array.isArray(bag.cameras) ? bag.cameras : [] };
}

export async function listFoalingPicker(barnId: string, signal?: AbortSignal): Promise<FoalingPickerMare[]> {
  const body = await api.get<{ mares?: FoalingPickerMare[] }>(`/api/barns/${encodeURIComponent(barnId)}/watch-mares/picker`, {
    signal,
    headers: barnHeaders(barnId),
    cache: "no-store",
  });
  return Array.isArray(body.mares) ? body.mares : [];
}

export async function assignCameraMare(
  barnId: string,
  cameraId: string,
  input: { memberHorseId?: string | null; pregnancyId?: string | null; mareName?: string; stallionName?: string; coverDate?: string; dueDate?: string; clear?: boolean },
): Promise<MareWatch | null> {
  const body = await api.put<{ mare: MareWatch | null }>(
    `/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}/mare`,
    input,
    { headers: barnHeaders(barnId) },
  );
  return body.mare ?? null;
}

export async function logFoalSigns(barnId: string, cameraId: string, signs: MareSigns): Promise<MareWatch | null> {
  const body = await api.post<{ mare: MareWatch | null }>(
    `/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}/foal-signs`,
    signs,
    { headers: barnHeaders(barnId) },
  );
  return body.mare ?? null;
}

export async function markCameraFoaled(
  barnId: string,
  cameraId: string,
  input: { foaledAt?: string; foalSex?: string; foalColor?: string; notes?: string; keepPostFoalingWatch?: boolean; leaveFoalingMode?: boolean },
): Promise<{ mare: MareWatch | null; promptLeaveFoalingMode?: boolean }> {
  return api.post(`/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}/foaled`, input, {
    headers: barnHeaders(barnId),
  });
}

export function barnWatchLivePath(barnId: string, cameraId = ""): string {
  const base = cameraId ? `/workspace/barn-watch/${encodeURIComponent(cameraId)}` : "/workspace/barn-watch";
  return barnId ? `${base}?barn=${encodeURIComponent(barnId)}` : base;
}
