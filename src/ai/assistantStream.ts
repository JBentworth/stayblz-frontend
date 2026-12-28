import { ApiError, apiRaw, friendly } from "../api";
import { parseAssistantTurn, type AssistantTurn } from "./assistantParse";
import {
  createSseParser,
  streamUnavailable,
  type AssistantHistoryTurn,
  type AssistantStreamStatus,
  type SseEvent,
} from "./assistantStreamParse";

export {
  assistantStatusLabel,
  createSseParser,
  parseSseBlock,
  sanitizeAssistantHistory,
  streamUnavailable,
  ASSISTANT_HISTORY_CHARS,
  ASSISTANT_HISTORY_LIMIT,
  type AssistantHistoryTurn,
  type AssistantStreamStatus,
  type SseEvent,
} from "./assistantStreamParse";

export const ASSISTANT_STREAM_PATH = "/api/ai/assistant/chat/stream";
export const ASSISTANT_STREAM_TIMEOUT_MS = 60_000;

function streamTimeout(signal?: AbortSignal) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ASSISTANT_STREAM_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", onAbort, { once: true });
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    done: () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    },
  };
}

function readChunk(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  signal: AbortSignal,
): Promise<ReadableStreamReadResult<Uint8Array>> {
  if (signal.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      void reader.cancel().catch(() => undefined);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    reader.read().then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

export type AssistantChatAttachment = {
  type: "image";
  dataUrl: string;
  name: string;
};

export type AssistantChatPayload = {
  message: string;
  threadId?: string | null;
  conversationId?: string | null;
  pathname: string;
  route?: string;
  search?: string;
  pageContext?: Record<string, string>;
  history?: AssistantHistoryTurn[];
  attachments?: AssistantChatAttachment[];
  liveVision?: boolean;
  voiceMode?: boolean;
  stableId?: string;
  barnId?: string;
};

export type AssistantStreamHandlers = {
  onStatus?: (status: AssistantStreamStatus) => void;
  onDelta?: (text: string) => void;
};

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function streamBody(body: AssistantChatPayload) {
  return JSON.stringify({
    message: body.message,
    threadId: body.threadId ?? null,
    conversationId: body.conversationId ?? body.threadId ?? null,
    pathname: body.pathname,
    route: body.route ?? body.pathname,
    search: body.search ?? "",
    pageContext: body.pageContext ?? {},
    history: body.history ?? [],
    attachments: body.attachments ?? [],
    liveVision: body.liveVision === true,
    voiceMode: body.voiceMode === true,
    ...(body.stableId ? { stableId: body.stableId, barnId: body.barnId ?? body.stableId } : {}),
  });
}

export async function readAssistantChatStream(
  body: AssistantChatPayload,
  handlers: AssistantStreamHandlers = {},
  signal?: AbortSignal,
): Promise<AssistantTurn> {
  const limit = streamTimeout(signal);
  let res: Response;
  try {
    res = await apiRaw(ASSISTANT_STREAM_PATH, {
      method: "POST",
      signal: limit.signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...(body.stableId ? { "X-Stayblz-Stable": body.stableId } : {}),
      },
      body: streamBody(body),
    });
  } catch (error) {
    limit.done();
    if (limit.timedOut()) throw new ApiError(0, friendly.timeout, "timeout");
    if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) throw error;
    if (error instanceof ApiError && (error.status === 404 || error.status === 405 || error.status === 501)) {
      throw new ApiError(error.status, error.message, "stream_unavailable", error.retryAfterSeconds, error.details);
    }
    throw error;
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream") || !res.body) {
    limit.done();
    throw new ApiError(res.status, friendly.unavailable, "stream_unavailable");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const parser = createSseParser();
  let assembled = "";
  let sawDelta = false;
  let doneTurn: AssistantTurn | null = null;

  const handle = (event: SseEvent) => {
    let payload: unknown = null;
    try {
      payload = event.data ? JSON.parse(event.data) : null;
    } catch {
      payload = { text: event.data };
    }
    const row = record(payload);
    if (event.event === "status") {
      handlers.onStatus?.({
        phase: typeof row?.phase === "string" ? row.phase : "thinking",
        kind: typeof row?.kind === "string" ? row.kind : undefined,
      });
      return;
    }
    if (event.event === "delta") {
      const text = typeof row?.text === "string" ? row.text : "";
      if (!text) return;
      sawDelta = true;
      assembled += text;
      handlers.onDelta?.(text);
      return;
    }
    if (event.event === "done") {
      doneTurn = parseAssistantTurn(payload);
      return;
    }
    if (event.event === "error") {
      const message = typeof row?.error === "string" && row.error.trim() ? row.error.trim() : friendly.server;
      const code = typeof row?.code === "string" ? row.code : "stream_error";
      throw new ApiError(500, message, code, 0, row ?? {});
    }
  };

  try {
    while (true) {
      const { done, value } = await readChunk(reader, limit.signal);
      if (done) break;
      for (const event of parser.push(decoder.decode(value, { stream: true }))) {
        handle(event);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    for (const event of parser.push(decoder.decode())) {
      handle(event);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    for (const event of parser.flush()) {
      handle(event);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  } catch (error) {
    try {
      await reader.cancel();
    } catch {
      /* The stream already closed. */
    }
    if (limit.timedOut()) throw new ApiError(0, friendly.timeout, "timeout");
    if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) throw error;
    if (error instanceof ApiError) {
      if (!sawDelta && streamUnavailable(error)) throw error;
      throw error;
    }
    if (!sawDelta) throw new ApiError(0, friendly.network, "network");
    throw error instanceof Error ? error : new ApiError(0, friendly.network, "network");
  } finally {
    limit.done();
  }

  const finished = doneTurn as AssistantTurn | null;
  if (finished?.reply.trim()) {
    if (!finished.threadId && body.threadId) return { ...finished, threadId: body.threadId };
    return finished;
  }
  if (assembled.trim()) {
    const fallback = parseAssistantTurn({ reply: assembled, threadId: body.threadId ?? null });
    if (fallback) return fallback;
  }
  throw new ApiError(0, friendly.network, sawDelta || finished ? "stream_incomplete" : "stream_unavailable");
}
