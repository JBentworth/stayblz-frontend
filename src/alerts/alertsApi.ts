import { api } from "../api";
import type { AlertPrefs } from "./alertContract";

export const alertsApi = {
  prefs: (signal?: AbortSignal) => api.get<{ prefs: AlertPrefs }>("/api/alerts/prefs", { signal }),
  savePrefs: (patch: Partial<AlertPrefs>) => api.post<{ prefs: AlertPrefs }>("/api/alerts/prefs", patch),
  opened: (deliveryId: string, ref: string) =>
    api.post<{ ok: true }>("/api/alerts/events", { event: "alert_opened", props: { deliveryId, ref } }),
  pushOptIn: (source: string) => api.post<{ ok: true }>("/api/alerts/push-opt-in", { source }),
  promptEvent: (source: string) => api.post<{ ok: true }>("/api/alerts/events", { event: "push_prompt", props: { source } }),
};
