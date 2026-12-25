import { api, ApiError } from "../api";
import { aiApi } from "./api";
import { isNotReady, isUnconfigured } from "./contract";
import { parseAssistantTurn, parseProactive, parseReminder, type AssistantReminder, type AssistantTurn } from "./assistantParse";

export const ASSISTANT_CHAT_TIMEOUT_MS = 60_000;
const LOCAL_REMINDERS = "stayblz.ai.reminders";

export type AssistantChatBody = {
  message: string;
  threadId?: string | null;
  pathname: string;
  search?: string;
  pageContext?: Record<string, string>;
  barnOffice?: boolean;
  stableId?: string;
};

function missing(error: unknown): boolean {
  if (isNotReady(error)) return true;
  return error instanceof ApiError && (error.status === 404 || error.status === 405 || error.code === "route_not_found");
}

function stableHeaders(stableId?: string): Record<string, string> | undefined {
  return stableId ? { "X-Stayblz-Stable": stableId } : undefined;
}

function readLocalReminders(): AssistantReminder[] {
  try {
    const raw = sessionStorage.getItem(LOCAL_REMINDERS);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return parseProactive(parsed);
  } catch {
    return [];
  }
}

function writeLocalReminders(items: AssistantReminder[]) {
  try {
    sessionStorage.setItem(LOCAL_REMINDERS, JSON.stringify(items));
  } catch {
    /* Storage blocked: reminders stay in memory for this page. */
  }
}

function localId() {
  return `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const assistantApi = {
  chat: async (body: AssistantChatBody): Promise<AssistantTurn> => {
    try {
      const turn = parseAssistantTurn(
        await api.post<unknown>(
          "/api/ai/assistant/chat",
          {
            message: body.message,
            threadId: body.threadId ?? null,
            pathname: body.pathname,
            search: body.search ?? "",
            pageContext: body.pageContext ?? {},
          },
          { timeoutMs: ASSISTANT_CHAT_TIMEOUT_MS },
        ),
      );
      if (turn) return turn;
    } catch (error) {
      if (!missing(error) && !(error instanceof ApiError && error.status === 402)) throw error;
      if (error instanceof ApiError && error.status === 402) throw error;
    }

    if (body.barnOffice && body.stableId) {
      const turn = parseAssistantTurn(
        await api.post<unknown>(
          "/api/workspace/billing/assistant/chat",
          { message: body.message, threadId: body.threadId ?? null },
          { timeoutMs: ASSISTANT_CHAT_TIMEOUT_MS, headers: stableHeaders(body.stableId) },
        ),
        "anna",
      );
      if (turn) return turn;
    }

    try {
      const result = await aiApi.run("barn-copilot", { prompt: body.message });
      const reply = result?.summary || result?.title || "";
      if (reply) {
        return {
          threadId: body.threadId ?? null,
          messageId: null,
          reply,
          pendingAction: null,
          suggestedPrompts: [],
          navigateTo: null,
          highlight: null,
          speaker: "Stayblz AI",
        };
      }
    } catch (error) {
      if (!missing(error) && !isUnconfigured(error) && !(error instanceof ApiError && (error.status === 402 || error.status === 403))) {
        throw error;
      }
    }

    return {
      threadId: body.threadId ?? null,
      messageId: null,
      reply: "Stayblz AI is here. The assistant chat isn't on this server yet, so I can't look up live barn records. You can still open Reminders or ask again after the next update.",
      pendingAction: null,
      suggestedPrompts: [],
      navigateTo: null,
      highlight: null,
      speaker: body.barnOffice ? "Anna" : "Stayblz AI",
    };
  },

  confirm: async (pending: { id: string; source: "assistant" | "anna" }, stableId?: string) => {
    if (pending.source === "anna" && stableId) {
      return api.post(`/api/workspace/billing/assistant/actions/${pending.id}/confirm`, {}, { headers: stableHeaders(stableId) });
    }
    try {
      return await api.post(`/api/ai/assistant/actions/${pending.id}/confirm`, { confirm: true });
    } catch (error) {
      if (stableId && missing(error)) {
        return api.post(`/api/workspace/billing/assistant/actions/${pending.id}/confirm`, {}, { headers: stableHeaders(stableId) });
      }
      throw error;
    }
  },

  cancel: async (pending: { id: string; source: "assistant" | "anna" }, stableId?: string) => {
    if (pending.source === "anna" && stableId) {
      return api.post(`/api/workspace/billing/assistant/actions/${pending.id}/cancel`, {}, { headers: stableHeaders(stableId) });
    }
    try {
      return await api.post(`/api/ai/assistant/actions/${pending.id}/cancel`, {});
    } catch (error) {
      if (stableId && missing(error)) {
        return api.post(`/api/workspace/billing/assistant/actions/${pending.id}/cancel`, {}, { headers: stableHeaders(stableId) });
      }
      throw error;
    }
  },

  proactive: async (): Promise<AssistantReminder[]> => {
    try {
      return parseProactive(await api.get<unknown>("/api/ai/assistant/proactive", { background: true, cache: "no-store" }));
    } catch (error) {
      if (!missing(error)) throw error;
      return readLocalReminders();
    }
  },

  addReminder: async (input: { title: string; kind?: string; dueAt?: string | null; path?: string | null }): Promise<AssistantReminder> => {
    try {
      const created = parseReminder(await api.post<unknown>("/api/ai/assistant/proactive", input));
      if (created) return created;
    } catch (error) {
      if (!missing(error)) throw error;
    }
    const next: AssistantReminder = {
      id: localId(),
      kind: input.kind === "bill_owner" || input.kind === "collect_payment" || input.kind === "nomination" ? input.kind : "custom",
      title: input.title,
      body: "",
      dueAt: input.dueAt ?? null,
      path: input.path ?? null,
      actionLabel: "Open",
      status: "due",
    };
    writeLocalReminders([next, ...readLocalReminders()]);
    return next;
  },

  completeReminder: async (id: string) => {
    try {
      await api.post(`/api/ai/assistant/proactive/${encodeURIComponent(id)}/complete`, { confirm: true });
      return;
    } catch (error) {
      if (!missing(error) && !id.startsWith("local-")) throw error;
    }
    writeLocalReminders(readLocalReminders().filter((item) => item.id !== id));
  },

  snoozeReminder: async (id: string, until?: string) => {
    try {
      await api.post(`/api/ai/assistant/proactive/${encodeURIComponent(id)}/snooze`, { until: until ?? null });
      return;
    } catch (error) {
      if (!missing(error) && !id.startsWith("local-")) throw error;
    }
    writeLocalReminders(readLocalReminders().map((item) => (item.id === id ? { ...item, status: "snoozed" as const } : item)));
  },

  feedback: async (body: { threadId?: string | null; messageId?: string | null; rating: "up" | "down"; note?: string }) => {
    try {
      await api.post("/api/ai/assistant/feedback", body);
    } catch (error) {
      if (!missing(error)) throw error;
    }
  },
};
