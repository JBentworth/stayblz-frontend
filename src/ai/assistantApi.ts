import { api, ApiError } from "../api";
import { aiApi } from "./api";
import { isMissingRoute } from "./contract";
import { parseAssistantTurn, parseProactive, parseReminder, type AssistantReminder, type AssistantTurn } from "./assistantParse";
import {
  readAssistantChatStream,
  streamUnavailable,
  type AssistantChatPayload,
  type AssistantHistoryTurn,
  type AssistantStreamHandlers,
} from "./assistantStream";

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
  history?: AssistantHistoryTurn[];
  signal?: AbortSignal;
};

function chatPayload(body: AssistantChatBody) {
  return {
    message: body.message,
    threadId: body.threadId ?? null,
    conversationId: body.threadId ?? null,
    pathname: body.pathname,
    route: body.pathname,
    search: body.search ?? "",
    pageContext: body.pageContext ?? {},
    history: body.history ?? [],
  };
}

function aborted(error: unknown, signal?: AbortSignal) {
  return !!signal?.aborted || (error instanceof DOMException && error.name === "AbortError");
}

/** A missing assistant route can fall back. A 503, timeout, or network error is a real send failure. */
function missing(error: unknown): boolean {
  if (isMissingRoute(error)) return true;
  return error instanceof ApiError && (error.status === 404 || error.status === 405 || error.status === 501);
}

export const ASSISTANT_SEND_FAILED = "Stayblz AI couldn't answer just now. Please try again.";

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
        await api.post<unknown>("/api/ai/assistant/chat", chatPayload(body), {
          timeoutMs: ASSISTANT_CHAT_TIMEOUT_MS,
          signal: body.signal,
        }),
      );
      if (turn) return turn;
    } catch (error) {
      if (aborted(error, body.signal)) throw error;
      if (!missing(error) && !(error instanceof ApiError && error.status === 402)) throw error;
      if (error instanceof ApiError && error.status === 402) throw error;
    }

    if (body.barnOffice && body.stableId) {
      try {
        const turn = parseAssistantTurn(
          await api.post<unknown>(
            "/api/workspace/billing/assistant/chat",
            { message: body.message, threadId: body.threadId ?? null },
            { timeoutMs: ASSISTANT_CHAT_TIMEOUT_MS, headers: stableHeaders(body.stableId), signal: body.signal },
          ),
          "anna",
        );
        if (turn) return turn;
      } catch (error) {
        if (error instanceof ApiError && error.status === 402) throw error;
        if (!missing(error)) throw error;
      }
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
      if (error instanceof ApiError && (error.status === 402 || error.status === 403)) throw error;
      if (!missing(error)) throw error;
    }

    throw new ApiError(503, ASSISTANT_SEND_FAILED, "assistant_unavailable");
  },

  chatTurn: async (body: AssistantChatBody, handlers: AssistantStreamHandlers = {}): Promise<AssistantTurn> => {
    let sawDelta = false;
    try {
      return await readAssistantChatStream(
        chatPayload(body) as AssistantChatPayload,
        {
          onStatus: handlers.onStatus,
          onDelta: (text) => {
            sawDelta = true;
            handlers.onDelta?.(text);
          },
        },
        body.signal,
      );
    } catch (error) {
      if (aborted(error, body.signal)) throw error;
      if (error instanceof ApiError && error.status === 402) throw error;
      if (!sawDelta && streamUnavailable(error)) return assistantApi.chat(body);
      throw error;
    }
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
