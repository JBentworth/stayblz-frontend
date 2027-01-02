import { API_BASE, ApiError } from "../../api";
import { tokenFrom } from "../parse";
import type { CameraToken } from "../types";
import { claimApprovedFrom, ownerPairingsFrom, ownerSessionsFrom, pairingCreatedFrom, snapshotFrom, tvCameraTokenPath } from "./parse";
import type { TvClaimApproved, TvOwnerPairing, TvOwnerSession, TvPairingCreated, TvSnapshot } from "./types";

export const TV_SNAPSHOT_TIMEOUT_MS = 8_000;
export const TV_POLL_MS = 7_000;
export const TV_RETRY_MS = 2_000;

type TvFetchResult = { status: number; body: unknown; retryAfterSeconds: number };

async function tvFetch(path: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<TvFetchResult> {
  const controller = new AbortController();
  const timeoutMs = init.timeoutMs ?? TV_SNAPSHOT_TIMEOUT_MS;
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const outer = init.signal;
  const onAbort = () => controller.abort();
  if (outer?.aborted) controller.abort();
  else outer?.addEventListener("abort", onAbort, { once: true });
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
    const retryAfterSeconds = Number(response.headers.get("Retry-After") ?? 0) || 0;
    let body: unknown = null;
    const text = await response.text();
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = { error: text };
      }
    }
    return { status: response.status, body, retryAfterSeconds };
  } catch (error) {
    if (controller.signal.aborted) throw new ApiError(0, "The TV request timed out.", "timeout");
    throw error instanceof ApiError ? error : new ApiError(0, "We can't reach Stayblz right now.", "network");
  } finally {
    window.clearTimeout(timer);
    outer?.removeEventListener("abort", onAbort);
  }
}

function fail(result: TvFetchResult, fallback: string): never {
  const bag = result.body && typeof result.body === "object" ? (result.body as Record<string, unknown>) : {};
  const message = typeof bag.error === "string" ? bag.error : fallback;
  const code = typeof bag.code === "string" ? bag.code : undefined;
  throw new ApiError(result.status, message, code, result.retryAfterSeconds, bag);
}

export async function createTvPairing(signal?: AbortSignal): Promise<TvPairingCreated> {
  const result = await tvFetch("/api/tv/barn-watch/pairing", { method: "POST", body: "{}", signal, timeoutMs: 12_000 });
  if (result.status !== 201 && result.status !== 200) fail(result, "A pairing code could not be created.");
  const pairing = pairingCreatedFrom(result.body);
  if (!pairing) throw new ApiError(500, "The pairing code could not be read.");
  return pairing;
}

export async function claimTvPairing(
  pairingId: string,
  claimSecret: string,
  signal?: AbortSignal,
): Promise<{ status: "pending" } | TvClaimApproved> {
  const result = await tvFetch("/api/tv/barn-watch/pairing/claim", {
    method: "POST",
    body: JSON.stringify({ pairingId, claimSecret }),
    signal,
    timeoutMs: 12_000,
  });
  if (result.status === 202) return { status: "pending" };
  if (result.status === 200) {
    const approved = claimApprovedFrom(result.body);
    if (!approved) throw new ApiError(500, "The TV approval could not be read.");
    return approved;
  }
  fail(result, "That pairing code has expired or was already used.");
}

export async function fetchTvSnapshot(signal?: AbortSignal): Promise<TvSnapshot> {
  const result = await tvFetch("/api/tv/barn-watch/snapshot", { method: "GET", signal, timeoutMs: TV_SNAPSHOT_TIMEOUT_MS });
  if (result.status !== 200) fail(result, "The barn cameras could not be loaded.");
  const snapshot = snapshotFrom(result.body);
  if (!snapshot) throw new ApiError(500, "The TV dashboard could not be read.");
  return snapshot;
}

export async function requestTvCameraToken(_barnId: string, cameraId: string, signal?: AbortSignal): Promise<CameraToken> {
  const result = await tvFetch(tvCameraTokenPath(cameraId), {
    method: "POST",
    body: "{}",
    signal,
    timeoutMs: 12_000,
  });
  if (result.status !== 200) fail(result, "The camera stream could not be opened.");
  const token = tokenFrom(result.body);
  if (!token) throw new ApiError(500, "The camera token could not be read.");
  return token;
}

export async function fetchTvSnapshotImage(cameraId: string, signal?: AbortSignal): Promise<Blob> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12_000);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    const response = await fetch(`${API_BASE}/api/tv/barn-watch/cameras/${encodeURIComponent(cameraId)}/snapshot.jpg`, {
      credentials: "include",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new ApiError(response.status, "The camera still could not be loaded.");
    return await response.blob();
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

export async function approveTvPairing(barnId: string, code: string, name: string): Promise<{ pairingId: string; name: string }> {
  const { api } = await import("../../api");
  return api.post(`/api/barns/${encodeURIComponent(barnId)}/watch-tv/pairings/approve`, { code, name }, {
    headers: { "X-Stayblz-Stable": barnId },
  });
}

export async function listTvPairings(barnId: string, signal?: AbortSignal): Promise<TvOwnerPairing[]> {
  const { api } = await import("../../api");
  const body = await api.get<unknown>(`/api/barns/${encodeURIComponent(barnId)}/watch-tv/pairings`, {
    signal,
    headers: { "X-Stayblz-Stable": barnId },
    cache: "no-store",
  });
  const pairings = ownerPairingsFrom(body);
  if (!pairings) throw new ApiError(500, "The waiting TVs could not be read.");
  return pairings;
}

export async function revokeTvPairing(barnId: string, pairingId: string): Promise<void> {
  const { api } = await import("../../api");
  await api.delete(`/api/barns/${encodeURIComponent(barnId)}/watch-tv/pairings/${encodeURIComponent(pairingId)}`, {
    headers: { "X-Stayblz-Stable": barnId },
  });
}

export async function listTvSessions(barnId: string, signal?: AbortSignal): Promise<TvOwnerSession[]> {
  const { api } = await import("../../api");
  const body = await api.get<unknown>(`/api/barns/${encodeURIComponent(barnId)}/watch-tv/sessions`, {
    signal,
    headers: { "X-Stayblz-Stable": barnId },
    cache: "no-store",
  });
  const sessions = ownerSessionsFrom(body);
  if (!sessions) throw new ApiError(500, "The paired TVs could not be read.");
  return sessions;
}

export async function revokeTvSession(barnId: string, sessionId: string): Promise<void> {
  const { api } = await import("../../api");
  await api.delete(`/api/barns/${encodeURIComponent(barnId)}/watch-tv/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { "X-Stayblz-Stable": barnId },
  });
}
