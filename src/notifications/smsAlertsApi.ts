import { api, ApiError } from "../api";

export type SmsAlertChange = {
  phone?: string;
  optedIn?: boolean;
  enabled?: boolean;
  types?: Record<string, boolean>;
};

export const smsAlertsApi = {
  get: (signal?: AbortSignal) => api.get<unknown>("/api/notifications/sms", { signal }),
  save: async (changes: SmsAlertChange) => {
    try {
      return await api.put<unknown>("/api/notifications/sms", changes);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 404 || error.status === 405)) {
        return api.post<unknown>("/api/notifications/sms", changes);
      }
      throw error;
    }
  },
};
