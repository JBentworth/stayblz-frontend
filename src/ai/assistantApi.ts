import { api, ApiError } from "../api";
import { aiApi } from "./api";
import { isMissingRoute } from "./contract";
import {
  parseAssistantTurn,
  parseCreatedReminder,
  parseReminderList,
  type AssistantReminder,
  type AssistantTurn,
  type ReminderList,
} from "./assistantParse";
import type { AssistantImageAttachment } from "./assistantAttach";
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
  choiceStableId?: string;
  history?: AssistantHistoryTurn[];
  attachments?: AssistantImageAttachment[];
  liveVision?: boolean;
  voiceMode?: boolean;
  signal?: AbortSignal;
};

function activeStableId(body: AssistantChatBody): string | undefined {
  const fromPage = typeof body.pageContext?.stableId === "string" ? body.pageContext.stableId.trim() : "";
  const id = (body.choiceStableId || body.stableId || fromPage || "").trim();
  return id || undefined;
}

function chatPayload(body: AssistantChatBody) {
  const stableId = activeStableId(body);
  return {
    message: body.message,
    threadId: body.threadId ?? null,
    conversationId: body.threadId ?? null,
    pathname: body.pathname,
    route: body.pathname,
    search: body.search ?? "",
    pageContext: body.pageContext ?? {},
    history: body.history ?? [],
    attachments: body.attachments ?? [],
    liveVision: body.liveVision === true,
    voiceMode: body.voiceMode === true,
    ...(stableId ? { stableId, barnId: stableId } : {}),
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

function actionBody(stableId: string | undefined, extra: Record<string, unknown> = {}) {
  return stableId ? { ...extra, stableId, barnId: stableId } : extra;
}

function readLocalReminders(): AssistantReminder[] {
  try {
    const raw = sessionStorage.getItem(LOCAL_REMINDERS);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return parseReminderList(parsed).items;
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
          headers: stableHeaders(activeStableId(body)),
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
            { message: body.message, threadId: body.threadId ?? null, attachments: body.attachments ?? [] },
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
          chips: [],
          choices: [],
          usage: result?.usage ?? null,
          degraded: false,
          notice: null,
          stakesCard: null,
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
      if (error instanceof ApiError && error.code === "timeout") throw error;
      if (!sawDelta && streamUnavailable(error)) return assistantApi.chat(body);
      throw error;
    }
  },


  confirm: async (pending: { id: string; source: "assistant" | "anna" }, stableId?: string) => {
    const body = actionBody(stableId, { confirm: true });
    const headers = stableHeaders(stableId);
    if (pending.source === "anna" && stableId) {
      return api.post(`/api/workspace/billing/assistant/actions/${pending.id}/confirm`, body, { headers });
    }
    try {
      return await api.post(`/api/ai/assistant/actions/${pending.id}/confirm`, body, { headers });
    } catch (error) {
      if (stableId && missing(error)) {
        return api.post(`/api/workspace/billing/assistant/actions/${pending.id}/confirm`, body, { headers });
      }
      throw error;
    }
  },

  approve: async (pending: { id: string; source: "assistant" | "anna" }, stableId?: string) => {
    const body = actionBody(stableId, { id: pending.id, actionId: pending.id, confirm: true });
    const headers = stableHeaders(stableId);
    if (pending.source === "anna" && stableId) {
      return api.post(`/api/workspace/billing/assistant/actions/${pending.id}/confirm`, body, { headers });
    }
    try {
      return await api.post("/api/ai/assistant/confirm", body, { headers });
    } catch (error) {
      if (missing(error)) return assistantApi.confirm(pending, stableId);
      throw error;
    }
  },

  cancel: async (pending: { id: string; source: "assistant" | "anna" }, stableId?: string) => {
    const body = actionBody(stableId);
    const headers = stableHeaders(stableId);
    if (pending.source === "anna" && stableId) {
      return api.post(`/api/workspace/billing/assistant/actions/${pending.id}/cancel`, body, { headers });
    }
    try {
      return await api.post(`/api/ai/assistant/actions/${pending.id}/cancel`, body, { headers });
    } catch (error) {
      if (stableId && missing(error)) {
        return api.post(`/api/workspace/billing/assistant/actions/${pending.id}/cancel`, body, { headers });
      }
      throw error;
    }
  },

  listReminders: async (): Promise<ReminderList> => {
    try {
      return parseReminderList(await api.get<unknown>("/api/ai/assistant/reminders", { background: true }));
    } catch (error) {
      if (!missing(error)) throw error;
    }
    try {
      return parseReminderList(await api.get<unknown>("/api/ai/assistant/proactive", { background: true }));
    } catch (error) {
      if (!missing(error)) throw error;
      return { items: readLocalReminders(), migrationPending: false };
    }
  },

  proactive: async (): Promise<AssistantReminder[]> => {
    return (await assistantApi.listReminders()).items;
  },

  addReminder: async (input: { title: string; dueAt: string; kind?: string; path?: string | null }): Promise<AssistantReminder> => {
    const dueAt = input.dueAt.trim();
    if (!dueAt) throw new ApiError(400, "Give the reminder a due time.", "due_required");
    try {
      const body = await api.post<unknown>("/api/ai/assistant/reminders", { title: input.title, dueAt });
      const listed = parseReminderList(body);
      if (listed.migrationPending) throw new ApiError(503, "Reminders storage is waiting for database setup", "migration_pending");
      const created = parseCreatedReminder(body);
      if (created) return created;
    } catch (error) {
      if (error instanceof ApiError && error.code === "migration_pending") throw error;
      if (!missing(error)) throw error;
    }
    try {
      const created = parseCreatedReminder(await api.post<unknown>("/api/ai/assistant/proactive", { title: input.title, dueAt, kind: input.kind, path: input.path ?? null }));
      if (created) return created;
    } catch (error) {
      if (!missing(error)) throw error;
    }
    const next: AssistantReminder = {
      id: localId(),
      kind: input.kind === "bill_owner" || input.kind === "collect_payment" || input.kind === "nomination" ? input.kind : "custom",
      title: input.title,
      body: "",
      dueAt,
      path: input.path ?? null,
      actionLabel: "Open",
      status: "due",
    };
    writeLocalReminders([next, ...readLocalReminders()]);
    return next;
  },

  completeReminder: async (id: string) => {
    try {
      await api.patch(`/api/ai/assistant/reminders/${encodeURIComponent(id)}`, { status: "completed" });
      return;
    } catch (error) {
      if (!missing(error) && !id.startsWith("local-")) throw error;
    }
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
      await api.patch(`/api/ai/assistant/reminders/${encodeURIComponent(id)}`, {
        status: "snoozed",
        ...(until ? { snoozeUntil: until } : {}),
      });
      return;
    } catch (error) {
      if (!missing(error) && !id.startsWith("local-")) throw error;
    }
    try {
      await api.post(`/api/ai/assistant/proactive/${encodeURIComponent(id)}/snooze`, { until: until ?? null });
      return;
    } catch (error) {
      if (!missing(error) && !id.startsWith("local-")) throw error;
    }
    writeLocalReminders(readLocalReminders().map((item) => (item.id === id ? { ...item, status: "snoozed" as const } : item)));
  },

  deleteReminder: async (id: string) => {
    try {
      await api.delete(`/api/ai/assistant/reminders/${encodeURIComponent(id)}`);
      return;
    } catch (error) {
      if (!missing(error) && !id.startsWith("local-")) throw error;
    }
    writeLocalReminders(readLocalReminders().filter((item) => item.id !== id));
  },

  feedback: async (body: { threadId?: string | null; messageId?: string | null; rating: "up" | "down"; note?: string }) => {
    try {
      await api.post("/api/ai/assistant/feedback", body);
    } catch (error) {
      if (!missing(error)) throw error;
    }
  },
};
