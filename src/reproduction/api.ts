import { useMemo } from "react";
import { API_BASE, api, apiRaw } from "../api";
import type {
  BillingCharge,
  BillingPreset,
  Check,
  CheckDraft,
  Cycle,
  EmbryoTransfer,
  Foaling,
  FrozenEmbryo,
  IcsiSession,
  Mare,
  MareDetail,
  Media,
  Overview,
  PatchMarePayload,
  PatchPregnancyPayload,
  Pregnancy,
  PublicReport,
  RecordFoalingPayload,
  Reminder,
  Share,
  TimingRecommendation,
  UltrasoundAnalysis,
  WalkthroughFindings,
  WatchLog,
} from "./types";
import { foalingClientsFrom } from "./foalingBillingRules";
import { icsiSessionsFrom, normalizeIcsiSession } from "./service";
import type {
  AcknowledgeResult,
  AnalyzeFrameResult,
  CameraBrandOption,
  CameraEvent,
  CameraWrite,
  FoalingCamera,
  RecommendedCamera,
  TestConnectionOk,
} from "./cameraTypes";

const BASE = "/api/workspace/reproduction";

export function reproHeaders(stableId: string) {
  return { "X-Stayblz-Stable": stableId };
}

export function useReproApi(stableId: string) {
  return useMemo(() => {
  const headers = reproHeaders(stableId);
  const get = <T,>(path: string, signal?: AbortSignal, live = false) =>
    api.get<T>(BASE + path, { headers, signal, cache: live ? "no-store" : undefined });
  const post = <T,>(path: string, body: unknown = {}, timeoutMs?: number) =>
    api.post<T>(BASE + path, body, { headers, timeoutMs });
  const patch = <T,>(path: string, body: unknown) => api.patch<T>(BASE + path, body, { headers });
  const del = <T,>(path: string) => api.delete<T>(BASE + path, { headers });

  return {
    overview: (signal?: AbortSignal) => get<Overview>("/overview", signal),
    mares: (signal?: AbortSignal) => get<{ mares: Mare[] }>("/mares", signal),
    recips: (signal?: AbortSignal) => get<{ recips: Mare[] }>("/recips", signal),
    enroll: (body: Record<string, unknown>) => post<{ mare: Mare }>("/mares", body),
    mare: (horseId: string, signal?: AbortSignal) => get<MareDetail>(`/mares/${encodeURIComponent(horseId)}`, signal),
    patchMare: (horseId: string, body: PatchMarePayload & Record<string, unknown>) => patch<{ mare: Mare }>(`/mares/${encodeURIComponent(horseId)}`, body),
    archiveMare: (horseId: string) => del<{ ok: true }>(`/mares/${encodeURIComponent(horseId)}`),
    cycles: (memberHorseId?: string, signal?: AbortSignal) =>
      get<{ cycles: Cycle[] }>(`/cycles${memberHorseId ? `?memberHorseId=${encodeURIComponent(memberHorseId)}` : ""}`, signal),
    createCycle: (body: Record<string, unknown>) => post<{ cycle: Cycle }>("/cycles", body),
    patchCycle: (id: string, body: Record<string, unknown>) => patch<{ cycle: Cycle }>(`/cycles/${encodeURIComponent(id)}`, body),
    cancelCycle: (id: string) => del<{ ok: true }>(`/cycles/${encodeURIComponent(id)}`),
    embryoTransfers: (signal?: AbortSignal) => get<{ embryoTransfers: EmbryoTransfer[] }>("/embryo-transfers", signal),
    createEt: (body: Record<string, unknown>) => post<{ embryoTransfer: EmbryoTransfer }>("/embryo-transfers", body),
    patchEt: (id: string, body: Record<string, unknown>) => patch<{ embryoTransfer: EmbryoTransfer }>(`/embryo-transfers/${encodeURIComponent(id)}`, body),
    deleteEt: (id: string) => del<{ ok: true }>(`/embryo-transfers/${encodeURIComponent(id)}`),
    checks: (memberHorseId?: string, signal?: AbortSignal) =>
      get<{ checks: Check[] }>(`/checks${memberHorseId ? `?memberHorseId=${encodeURIComponent(memberHorseId)}` : ""}`, signal),
    createCheck: (body: CheckDraft & { memberHorseId: string }) =>
      post<{ check: Check; recommendation: TimingRecommendation }>("/checks", body),
    check: (id: string, signal?: AbortSignal) => get<{ check: Check; media: Media[] }>(`/checks/${encodeURIComponent(id)}`, signal),
    patchCheck: (id: string, body: CheckDraft) => patch<{ check: Check }>(`/checks/${encodeURIComponent(id)}`, body),
    deleteCheck: (id: string) => del<{ ok: true }>(`/checks/${encodeURIComponent(id)}`),
    timing: (body: Record<string, unknown>) => post<{ recommendation: TimingRecommendation }>("/timing-recommendation", body),
    listMedia: (checkId: string, signal?: AbortSignal) => get<{ media: Media[] }>(`/checks/${encodeURIComponent(checkId)}/media`, signal),
    uploadMedia: async (checkId: string, file: Blob, mimeType: string) => {
      const response = await apiRaw(`${BASE}/checks/${encodeURIComponent(checkId)}/media`, {
        method: "POST",
        headers: { ...headers, "Content-Type": mimeType },
        body: file,
      });
      return (await response.json()) as { media: Media };
    },
    mediaBlob: async (mediaId: string) => {
      const response = await apiRaw(`${BASE}/media/${encodeURIComponent(mediaId)}`, { headers });
      return response.blob();
    },
    deleteMedia: (mediaId: string) => del<{ ok: true }>(`/media/${encodeURIComponent(mediaId)}`),
    analyze: (body: Record<string, unknown>) =>
      post<{ analysis: UltrasoundAnalysis }>("/ai/analyze-ultrasound", body, 50_000),
    walkthrough: (body: Record<string, unknown>) =>
      post<{ spokenReply: string; extractedFindings: WalkthroughFindings }>("/ai/walkthrough", body, 50_000),
    reminders: (query: { status?: string; memberHorseId?: string } = {}, signal?: AbortSignal) => {
      const params = new URLSearchParams();
      if (query.status) params.set("status", query.status);
      if (query.memberHorseId) params.set("memberHorseId", query.memberHorseId);
      const suffix = params.toString() ? `?${params}` : "";
      return get<{ reminders: Reminder[] }>(`/reminders${suffix}`, signal);
    },
    createReminder: (body: Record<string, unknown>) => post<{ reminder: Reminder }>("/reminders", body),
    patchReminder: (id: string, body: Record<string, unknown>) => patch<{ reminder: Reminder }>(`/reminders/${encodeURIComponent(id)}`, body),
    completeReminder: (id: string) => post<{ reminder: Reminder }>(`/reminders/${encodeURIComponent(id)}/complete`, {}),
    dismissReminder: (id: string) => post<{ reminder: Reminder }>(`/reminders/${encodeURIComponent(id)}/dismiss`, {}),
    presets: (signal?: AbortSignal) => get<{ presets: BillingPreset[] }>("/billing/presets", signal),
    charge: (body: Record<string, unknown>) => post<{ charge: BillingCharge }>("/billing/charge", body),
    pregnancies: (status?: string, signal?: AbortSignal) =>
      get<{ pregnancies: Pregnancy[] }>(`/pregnancies${status ? `?status=${encodeURIComponent(status)}` : ""}`, signal),
    createPregnancy: (body: Record<string, unknown>) => post<{ pregnancy: Pregnancy }>("/pregnancies", body),
    pregnancy: (id: string, signal?: AbortSignal) =>
      get<{ pregnancy: Pregnancy; watchLogs: WatchLog[]; foaling: Foaling | null }>(`/pregnancies/${encodeURIComponent(id)}`, signal),
    patchPregnancy: (id: string, body: PatchPregnancyPayload & Record<string, unknown>) => patch<{ pregnancy: Pregnancy }>(`/pregnancies/${encodeURIComponent(id)}`, body),
    watchLogs: (id: string, signal?: AbortSignal) => get<{ watchLogs: WatchLog[] }>(`/pregnancies/${encodeURIComponent(id)}/watch-logs`, signal),
    addWatchLog: (id: string, body: Record<string, unknown>) =>
      post<{ watchLog: WatchLog }>(`/pregnancies/${encodeURIComponent(id)}/watch-logs`, body),
    recordFoaling: (id: string, body: RecordFoalingPayload & Record<string, unknown>) => post<{ foaling: Foaling }>(`/pregnancies/${encodeURIComponent(id)}/foal`, body),
    createFoal: (foalingId: string, name?: string) =>
      post<{ horse: { id: string; horseName?: string }; foaling: Foaling }>(`/foalings/${encodeURIComponent(foalingId)}/create-foal`, name ? { name } : {}),
    shares: (memberHorseId?: string, signal?: AbortSignal) =>
      get<{ shares: Share[] }>(`/shares${memberHorseId ? `?memberHorseId=${encodeURIComponent(memberHorseId)}` : ""}`, signal),
    createShare: (body: Record<string, unknown>) =>
      post<{ share: Share; sharePath: string; emailSent: boolean; smsSent: boolean }>("/shares", body),
    revokeShare: (id: string) => post<{ share: Share }>(`/shares/${encodeURIComponent(id)}/revoke`, {}),
    frozenEmbryos: (query: { status?: string; ownership?: string; origin?: string } = {}, signal?: AbortSignal) => {
      const params = new URLSearchParams();
      if (query.status) params.set("status", query.status);
      if (query.ownership) params.set("ownership", query.ownership);
      if (query.origin) params.set("origin", query.origin);
      const suffix = params.toString() ? `?${params}` : "";
      return get<{ items: FrozenEmbryo[] }>(`/frozen-embryos${suffix}`, signal);
    },
    createFrozenEmbryo: (body: Record<string, unknown>) => post<{ item: FrozenEmbryo }>("/frozen-embryos", body),
    patchFrozenEmbryo: (id: string, body: Record<string, unknown>) =>
      patch<{ item: FrozenEmbryo }>(`/frozen-embryos/${encodeURIComponent(id)}`, body),
    deleteFrozenEmbryo: (id: string) => del<{ ok: true }>(`/frozen-embryos/${encodeURIComponent(id)}`),
    transferFrozenEmbryo: (id: string, body: { recipHorseId: string; transferDate: string; notes?: string }) =>
      post<{ item: FrozenEmbryo; transfer: EmbryoTransfer }>(`/frozen-embryos/${encodeURIComponent(id)}/transfer`, body),
    icsiSessions: async (signal?: AbortSignal) => {
      const body = await get<unknown>("/icsi-sessions", signal);
      return { sessions: icsiSessionsFrom(body) };
    },
    createIcsiSession: async (body: Record<string, unknown>) => {
      const saved = await post<{ session?: unknown; item?: unknown }>("/icsi-sessions", body);
      const session = normalizeIcsiSession(saved.session ?? saved.item ?? saved);
      if (!session) throw new Error("The ICSI session couldn't be saved.");
      return { session };
    },
    patchIcsiSession: async (id: string, body: Record<string, unknown>) => {
      const saved = await patch<{ session?: unknown; item?: unknown }>(`/icsi-sessions/${encodeURIComponent(id)}`, body);
      const session = normalizeIcsiSession(saved.session ?? saved.item ?? saved);
      if (!session) throw new Error("The ICSI session couldn't be updated.");
      return { session };
    },
    deleteIcsiSession: (id: string) => del<{ ok: true }>(`/icsi-sessions/${encodeURIComponent(id)}`),
    freezeIcsiSession: (id: string, body: Record<string, unknown>) =>
      post<{ session?: IcsiSession; items?: FrozenEmbryo[]; embryos?: FrozenEmbryo[] }>(
        `/icsi-sessions/${encodeURIComponent(id)}/freeze`,
        body,
      ),
    foalingOverview: (signal?: AbortSignal) => get<unknown>("/foaling-billing/overview", signal),
    foalingClients: async (signal?: AbortSignal) => {
      const body = await get<unknown>("/billing/clients", signal);
      return { clients: foalingClientsFrom(body) };
    },
    startFoalingStay: (body: Record<string, unknown>) => post<{ stay: unknown }>("/foaling-billing/stays", body),
    patchFoalingStay: (id: string, body: Record<string, unknown>) =>
      patch<{ stay: unknown }>(`/foaling-billing/stays/${encodeURIComponent(id)}`, body),
    billFoalingStay: (id: string, body: Record<string, unknown> = {}) =>
      post<unknown>(`/foaling-billing/stays/${encodeURIComponent(id)}/bill-through`, body),
    departFoalingStay: (id: string, body: Record<string, unknown> = {}) =>
      post<unknown>(`/foaling-billing/stays/${encodeURIComponent(id)}/depart`, body),
    logFoalingService: (body: Record<string, unknown>) => post<{ charge: unknown }>("/foaling-billing/services", body),
    foalingCharges: (memberHorseId?: string, signal?: AbortSignal) =>
      get<unknown>(`/foaling-billing/charges${memberHorseId ? `?memberHorseId=${encodeURIComponent(memberHorseId)}` : ""}`, signal),
    recommendedCameras: (signal?: AbortSignal) =>
      get<{ cameras: RecommendedCamera[]; brands: CameraBrandOption[] }>("/cameras/recommended", signal),
    cameras: (signal?: AbortSignal) => get<{ cameras: FoalingCamera[] }>("/cameras", signal, true),
    createCamera: (body: CameraWrite) => post<{ camera: FoalingCamera }>("/cameras", body),
    patchCamera: (id: string, body: Partial<CameraWrite>) =>
      patch<{ camera: FoalingCamera }>(`/cameras/${encodeURIComponent(id)}`, body),
    deleteCamera: (id: string) => del<{ ok: true }>(`/cameras/${encodeURIComponent(id)}`),
    testCameraConnection: (id: string) =>
      post<TestConnectionOk>(`/cameras/${encodeURIComponent(id)}/test-connection`, {}, 20_000),
    analyzeCameraFrame: (id: string, body: { imageBase64?: string; mimeType?: string } = {}) =>
      post<AnalyzeFrameResult>(`/cameras/${encodeURIComponent(id)}/analyze-frame`, body, 50_000),
    testCameraAlert: (id: string) =>
      post<{ ok: true; event: CameraEvent; recipients: unknown; channels: unknown }>(
        `/cameras/${encodeURIComponent(id)}/test-alert`,
        {},
        30_000,
      ),
    cameraFrameBlob: async (id: string, signal?: AbortSignal) => {
      const response = await apiRaw(`${BASE}/cameras/${encodeURIComponent(id)}/frame`, { headers, signal });
      return response.blob();
    },
    cameraEvents: (
      query: { cameraId?: string; mareId?: string; severity?: string; unacknowledged?: boolean; limit?: number } = {},
      signal?: AbortSignal,
    ) => {
      const params = new URLSearchParams();
      if (query.cameraId) params.set("camera_id", query.cameraId);
      if (query.mareId) params.set("mare_id", query.mareId);
      if (query.severity) params.set("severity", query.severity);
      if (query.unacknowledged) params.set("unacknowledged", "true");
      params.set("limit", String(query.limit ?? 40));
      return get<{ events: CameraEvent[] }>(`/cameras/events?${params}`, signal, true);
    },
    acknowledgeCameraEvent: (eventId: string) =>
      post<AcknowledgeResult>(`/cameras/events/${encodeURIComponent(eventId)}/acknowledge`, {}),
  };
  }, [stableId]);
}

export async function loadPublicReport(token: string, signal?: AbortSignal) {
  return api.get<{ report: PublicReport }>(`/api/reproduction/share/${encodeURIComponent(token)}`, { signal });
}

export function publicMediaUrl(token: string, mediaId: string) {
  return `${API_BASE}/api/reproduction/share/${encodeURIComponent(token)}/media/${encodeURIComponent(mediaId)}`;
}
