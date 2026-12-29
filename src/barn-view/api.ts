import { useMemo } from "react";
import { ApiError, api, apiRaw } from "../api";
import { COMPATIBLE_CAMERAS } from "./catalog";
import {
  parseAccessList,
  parseBridges,
  parseCamera,
  parseCameras,
  parseCompatibleCameras,
  parseEvents,
  parsePairResult,
  parsePlayback,
} from "./parse";
import type { BarnCamera, CameraWrite, PlaybackToken } from "./types";

const BASE = "/api/barn-view";

export function barnViewHeaders(stableId?: string) {
  return stableId ? { "X-Stayblz-Stable": stableId } : undefined;
}

export function barnViewError(error: unknown, fallback = "Barn View could not load. Try again.") {
  if (error instanceof ApiError) {
    if (error.status === 404 || error.status === 503 || error.code === "schema_pending" || error.code === "route_not_found") {
      return "Barn View is not switched on for this barn yet.";
    }
    return error.message || fallback;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function barnViewApi(stableId?: string) {
  const headers = barnViewHeaders(stableId);
  const get = <T,>(path: string, signal?: AbortSignal) => api.get<T>(BASE + path, { headers, signal });
  const post = <T,>(path: string, body: unknown = {}, timeoutMs?: number) => api.post<T>(BASE + path, body, { headers, timeoutMs });
  const patch = <T,>(path: string, body: unknown) => api.patch<T>(BASE + path, body, { headers });
  const del = <T,>(path: string) => api.delete<T>(BASE + path, { headers });

  return {
    cameras: async (query: { horseId?: string; stableId?: string } = {}, signal?: AbortSignal) => {
      const params = new URLSearchParams();
      if (query.horseId) params.set("horseId", query.horseId);
      if (query.stableId) params.set("stableId", query.stableId);
      const suffix = params.toString() ? `?${params}` : "";
      return parseCameras(await get<unknown>(`/cameras${suffix}`, signal));
    },
    camera: async (id: string, uploadToken?: string, signal?: AbortSignal) => {
      const params = new URLSearchParams();
      if (uploadToken) params.set("t", uploadToken);
      const suffix = params.toString() ? `?${params}` : "";
      const body = await get<unknown>(`/cameras/${encodeURIComponent(id)}${suffix}`, signal);
      return parseCamera((body as { camera?: unknown }).camera ?? body);
    },
    createCamera: async (body: CameraWrite) => {
      const result = await post<{ camera?: unknown } | unknown>("/cameras", body);
      return parseCamera((result as { camera?: unknown }).camera ?? result);
    },
    patchCamera: async (id: string, body: { watchMode?: string; sampleIntervalSec?: number; customWatchPrompt?: string }) => {
      const result = await patch<{ camera?: unknown } | unknown>(`/cameras/${encodeURIComponent(id)}`, body);
      return parseCamera((result as { camera?: unknown }).camera ?? result);
    },
    deleteCamera: (id: string) => del<{ ok: true }>(`/cameras/${encodeURIComponent(id)}`),
    linkHorse: (id: string, horseId: string) => post(`/cameras/${encodeURIComponent(id)}/horses`, { horseId }),
    unlinkHorse: (id: string, horseId: string) => del(`/cameras/${encodeURIComponent(id)}/horses/${encodeURIComponent(horseId)}`),
    grants: async (id: string, signal?: AbortSignal) => parseAccessList(await get<unknown>(`/cameras/${encodeURIComponent(id)}/grants`, signal)),
    grantAccess: (id: string, body: { email: string; granteeRole: string; level: string }) =>
      post(`/cameras/${encodeURIComponent(id)}/grants`, body),
    revokeAccess: (id: string, grantId: string) => del(`/cameras/${encodeURIComponent(id)}/grants/${encodeURIComponent(grantId)}`),
    playbackToken: async (id: string): Promise<PlaybackToken> => parsePlayback(await post(`/cameras/${encodeURIComponent(id)}/playback-token`, {})),
    uploadFrame: (id: string, body: { imageBase64: string; mimeType: string; uploadToken?: string }) => {
      const suffix = body.uploadToken ? `?t=${encodeURIComponent(body.uploadToken)}` : "";
      return post(`/cameras/${encodeURIComponent(id)}/frame${suffix}`, body, 50_000);
    },
    events: async (id: string, signal?: AbortSignal) => parseEvents(await get<unknown>(`/cameras/${encodeURIComponent(id)}/events`, signal)),
    acknowledge: (eventId: string) => post(`/events/${encodeURIComponent(eventId)}/acknowledge`, {}),
    bridges: async (signal?: AbortSignal) => parseBridges(await get<unknown>("/bridges", signal)),
    pairBridge: async (pairingCode: string) => parsePairResult(await post("/bridges/pair", { pairingCode })),
    deleteBridge: (id: string) => del(`/bridges/${encodeURIComponent(id)}`),
    compatibleCameras: async (signal?: AbortSignal) => {
      try {
        return parseCompatibleCameras(await get<unknown>("/compatible-cameras", signal));
      } catch {
        return { cameras: COMPATIBLE_CAMERAS, incompatible: [] };
      }
    },
    snapshotBlob: async (camera: BarnCamera, snapshotUrl?: string, signal?: AbortSignal) => {
      const path = snapshotUrl || camera.lastFrameUrl || `${BASE}/cameras/${encodeURIComponent(camera.id)}/frame`;
      if (path.startsWith("data:") || path.startsWith("blob:")) {
        const response = await fetch(path, { signal });
        return response.blob();
      }
      const response = await apiRaw(path.startsWith("http") || path.startsWith("/api/") ? path : `${BASE}/cameras/${encodeURIComponent(camera.id)}/frame`, {
        headers,
        signal,
      });
      if (!response.ok) throw new ApiError(response.status, "No stall photo yet.");
      return response.blob();
    },
  };
}

export function useBarnViewApi(stableId?: string) {
  return useMemo(() => barnViewApi(stableId), [stableId]);
}

export function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
