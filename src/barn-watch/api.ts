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
  cameraTrainingFrom,
  watchInvitesFrom,
  discoveredCamerasFrom,
  monitoringFrom,
  pairingCodeFrom,
  watchDevicesFrom,
  watchOnCallFrom,
  watchableBarnsFrom,
  cameraCapacityFrom,
  addedCameraFrom,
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
  FalseAlarmReason,
  CameraTraining,
  CameraMonitoring,
  DiscoveredCamera,
  MonitorMode,
  PairingCode,
  WatchDevice,
  WatchOnCall,
  AlertActionResult,
  ClearAllResult,
  CameraPause,
  PauseMinutes,
  WatchAlertAction,
  WatchableBarn,
  CameraCapacity,
  AddedCameraResult,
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

function asBag(body: unknown): Record<string, unknown> | null {
  return body && typeof body === "object" ? (body as Record<string, unknown>) : null;
}

function textField(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function pauseMinutesOf(value: unknown): PauseMinutes | undefined {
  return value === 15 || value === 30 || value === 60 ? value : undefined;
}

export function cameraPauseFrom(body: unknown): CameraPause | null {
  const bag = asBag(body);
  if (!bag) return null;
  const cameraId = textField(bag.cameraId);
  if (!cameraId) return null;
  return {
    cameraId,
    pausedUntil: textField(bag.pausedUntil) || null,
    pausedBy: textField(bag.pausedBy) || null,
    minutes: pauseMinutesOf(bag.minutes),
  };
}

export function alertActionFrom(body: unknown): AlertActionResult | null {
  const bag = asBag(body);
  if (!bag) return null;
  const eventId = textField(bag.eventId);
  const action = textField(bag.action);
  if (!eventId || (action !== "cleaning" && action !== "normal" && action !== "real")) return null;
  return {
    eventId,
    cameraId: textField(bag.cameraId),
    type: textField(bag.type),
    action,
    actionBy: textField(bag.actionBy),
    actionAt: textField(bag.actionAt),
    acknowledged: bag.acknowledged !== false,
    pausedUntil: textField(bag.pausedUntil) || null,
    pausedBy: textField(bag.pausedBy) || null,
    quietUntil: textField(bag.quietUntil) || null,
    quietTapCount: Number.isFinite(Number(bag.quietTapCount)) ? Number(bag.quietTapCount) : 0,
  };
}

export function clearAllFrom(body: unknown): ClearAllResult | null {
  const bag = asBag(body);
  if (!bag) return null;
  const cleared = Array.isArray(bag.cleared) ? bag.cleared.map((id) => textField(id)).filter(Boolean) : null;
  const skipped = Array.isArray(bag.skippedCritical) ? bag.skippedCritical.map((id) => textField(id)).filter(Boolean) : null;
  if (!cleared || !skipped) return null;
  return { cleared, skippedCritical: skipped, cameraId: textField(bag.cameraId) || null };
}

const alertControlAvailability = new Map<string, boolean>();

export function resetAlertControlAvailability() {
  alertControlAvailability.clear();
}

/** True only when GET pause answers with a camera pause payload. A 404 keeps today's I've got it. */
export async function barnWatchAlertControlsAvailable(barnId: string, cameraId: string, signal?: AbortSignal): Promise<boolean> {
  const cached = alertControlAvailability.get(barnId);
  if (cached !== undefined) return cached;
  try {
    const pause = await getCameraPause(barnId, cameraId, signal);
    const ok = !!pause;
    alertControlAvailability.set(barnId, ok);
    return ok;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) {
      alertControlAvailability.set(barnId, false);
      return false;
    }
    if (signal?.aborted) throw error;
    return false;
  }
}

export async function getCameraPause(barnId: string, cameraId: string, signal?: AbortSignal): Promise<CameraPause | null> {
  try {
    const body = await api.get<unknown>(
      `/api/barn-watch/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}/pause`,
      { signal, headers: barnHeaders(barnId), cache: "no-store", background: true },
    );
    return cameraPauseFrom(body);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return null;
    throw error;
  }
}

export async function pauseCamera(barnId: string, cameraId: string, minutes: PauseMinutes = 30): Promise<CameraPause> {
  const body = await api.post<unknown>(
    `/api/barn-watch/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}/pause`,
    { minutes },
    { headers: barnHeaders(barnId) },
  );
  const pause = cameraPauseFrom(body);
  if (!pause) throw new ApiError(500, "The camera pause could not be read.");
  return pause;
}

export async function resumeCamera(barnId: string, cameraId: string): Promise<CameraPause> {
  const body = await api.delete<unknown>(
    `/api/barn-watch/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}/pause`,
    { headers: barnHeaders(barnId) },
  );
  return cameraPauseFrom(body) ?? { cameraId, pausedUntil: null, pausedBy: null };
}

export async function sendAlertAction(
  barnId: string,
  eventId: string,
  action: Exclude<WatchAlertAction, "" | "clear_all">,
  pauseMinutes?: PauseMinutes,
): Promise<AlertActionResult> {
  const body = await api.post<unknown>(
    `/api/barn-watch/${encodeURIComponent(barnId)}/alerts/${encodeURIComponent(eventId)}/action`,
    action === "cleaning" ? { action, pauseMinutes: pauseMinutes ?? 30 } : { action },
    { headers: barnHeaders(barnId) },
  );
  const saved = alertActionFrom(body);
  if (!saved) throw new ApiError(500, "The alert action could not be read.");
  return saved;
}

export async function clearWatchAlerts(barnId: string, cameraId?: string): Promise<ClearAllResult> {
  const body = await api.post<unknown>(
    `/api/barn-watch/${encodeURIComponent(barnId)}/alerts/clear-all`,
    cameraId ? { cameraId } : {},
    { headers: barnHeaders(barnId) },
  );
  const saved = clearAllFrom(body);
  if (!saved) throw new ApiError(500, "Clear all could not be read.");
  return saved;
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
  const body = await api.get<unknown>(
    `/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}/monitoring`,
    { signal, headers: barnHeaders(barnId), cache: "no-store" },
  );
  return monitoringFrom(body);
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
  reason?: Exclude<FalseAlarmReason, "">,
): Promise<WatchFeedbackResult | null> {
  const body = await api.post<unknown>(
    `/api/barns/${encodeURIComponent(barnId)}/watch-events/${encodeURIComponent(eventId)}/feedback`,
    { label, ...(note ? { note } : {}), ...(reason ? { reason } : {}) },
    { headers: barnHeaders(barnId) },
  );
  return watchFeedbackFrom(body);
}

export async function listWatchTraining(barnId: string, signal?: AbortSignal): Promise<CameraTraining[]> {
  try {
    const body = await api.get<unknown>(`/api/barns/${encodeURIComponent(barnId)}/watch-training`, {
      signal,
      headers: barnHeaders(barnId),
      cache: "no-store",
    });
    return cameraTrainingFrom(body);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return [];
    throw error;
  }
}

export async function resetWatchTraining(barnId: string, cameraId: string): Promise<CameraTraining | null> {
  const body = await api.post<unknown>(
    `/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}/training/reset`,
    {},
    { headers: barnHeaders(barnId) },
  );
  return cameraTrainingFrom({ cameras: [body] })[0] ?? null;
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
): Promise<AddedCameraResult | null> {
  const body = await api.post<unknown>(
    `/api/barns/${encodeURIComponent(barnId)}/discovered-cameras/${encodeURIComponent(cameraId)}/add`,
    input,
    { headers: barnHeaders(barnId) },
  );
  return addedCameraFrom(body);
}

/** Null when the barns list is hidden (404) or the body is not a barns list. */
export async function listWatchableBarns(signal?: AbortSignal): Promise<WatchableBarn[] | null> {
  try {
    const body = await api.get<unknown>("/api/me/barn-watch/barns", {
      signal,
      cache: "no-store",
    });
    return watchableBarnsFrom(body);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return null;
    throw error;
  }
}

/** Null when self-serve is off (404) or the caller is not the owner (403). */
export async function getCameraCapacity(barnId: string, signal?: AbortSignal): Promise<CameraCapacity | null> {
  try {
    const body = await api.get<unknown>(`/api/barns/${encodeURIComponent(barnId)}/camera-capacity`, {
      signal,
      headers: barnHeaders(barnId),
      cache: "no-store",
    });
    return cameraCapacityFrom(body);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return null;
    throw error;
  }
}

export async function renameBarnCamera(barnId: string, cameraId: string, name: string): Promise<{ id: string; name: string }> {
  const body = await api.patch<unknown>(
    `/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}`,
    { name },
    { headers: barnHeaders(barnId) },
  );
  const bag = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const id = typeof bag?.id === "string" ? bag.id : cameraId;
  const nextName = typeof bag?.name === "string" && bag.name.trim() ? bag.name.trim() : name;
  return { id, name: nextName };
}

export async function removeBarnCamera(barnId: string, cameraId: string): Promise<void> {
  await api.delete(`/api/barns/${encodeURIComponent(barnId)}/cameras/${encodeURIComponent(cameraId)}`, {
    headers: barnHeaders(barnId),
  });
}

export async function revokeWatchDevice(barnId: string, deviceId: string): Promise<void> {
  await api.post(`/api/barns/${encodeURIComponent(barnId)}/watch-devices/${encodeURIComponent(deviceId)}/revoke`, {}, {
    headers: barnHeaders(barnId),
  });
}

export function barnWatchLivePath(barnId: string, cameraId = ""): string {
  const base = cameraId ? `/workspace/barn-watch/${encodeURIComponent(cameraId)}` : "/workspace/barn-watch";
  return barnId ? `${base}?barn=${encodeURIComponent(barnId)}` : base;
}
