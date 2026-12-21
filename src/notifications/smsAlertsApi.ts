import { api } from "../api";

export type SmsAlertChange = {
  phone?: string | null;
  alertsOptedIn?: boolean;
  consentAccepted?: boolean;
};

export const smsAlertsApi = {
  get: (signal?: AbortSignal) => api.get<unknown>("/api/sms/alerts", { signal }),
  save: (changes: SmsAlertChange) => api.put<unknown>("/api/sms/alerts", changes),
  optOut: () => api.post<unknown>("/api/sms/alerts/opt-out", {}),
};
