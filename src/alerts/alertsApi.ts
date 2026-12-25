import { api } from "../api";
import type { AlertPrefs } from "./alertContract";

/** A missing alerts route must not surface on pages that only record an open or a prompt. */
async function quietPost(path: string, body: unknown) {
  try {
    await api.post(path, body, { background: true });
  } catch {
    /* The alerts deploy can lag the frontend. A 404 stays silent. */
  }
}

export const alertsApi = {
  prefs: (signal?: AbortSignal) => api.get<{ prefs: AlertPrefs }>("/api/alerts/prefs", { signal }),
  savePrefs: (patch: Partial<AlertPrefs>) => api.post<{ prefs: AlertPrefs }>("/api/alerts/prefs", patch),
  opened: (deliveryId: string, ref: string) =>
    quietPost("/api/alerts/events", { event: "alert_opened", props: { deliveryId, ref } }),
  pushOptIn: (source: string) => api.post<{ ok: true }>("/api/alerts/push-opt-in", { source }),
  promptEvent: (source: string) => quietPost("/api/alerts/events", { event: "push_prompt", props: { source } }),
};
