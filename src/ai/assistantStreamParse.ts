export const ASSISTANT_HISTORY_LIMIT = 12;
export const ASSISTANT_HISTORY_CHARS = 1500;

export type AssistantHistoryTurn = { role: "user" | "assistant"; content: string };

export type AssistantStreamStatus = {
  phase: "thinking" | "searching" | string;
  kind?: "race" | "account" | "knowledge" | "billing" | string;
};

export type SseEvent = { event: string; data: string };

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function sanitizeAssistantHistory(lines: { role: string; text: string }[]): AssistantHistoryTurn[] {
  const turns: AssistantHistoryTurn[] = [];
  for (const line of lines) {
    if (line.role !== "user" && line.role !== "assistant") continue;
    const content = line.text.trim().slice(0, ASSISTANT_HISTORY_CHARS);
    if (!content) continue;
    turns.push({ role: line.role, content });
  }
  return turns.slice(-ASSISTANT_HISTORY_LIMIT);
}

export function assistantStatusLabel(status: AssistantStreamStatus | null | undefined): string {
  if (status?.phase === "searching") {
    if (status.kind === "race") return "Searching races…";
    if (status.kind === "account") return "Checking your account…";
    if (status.kind === "billing") return "Checking billing…";
    if (status.kind === "knowledge") return "Checking Stayblz knowledge…";
    return "Searching…";
  }
  return "Thinking…";
}

export function parseSseBlock(raw: string): SseEvent | null {
  let event = "message";
  const data: string[] = [];
  for (const line of raw.split("\n")) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) event = line.slice(6).trim() || "message";
    else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
  }
  if (!data.length) return null;
  return { event, data: data.join("\n") };
}

export function createSseParser() {
  let buffer = "";
  const take = (flush: boolean): SseEvent[] => {
    buffer = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const events: SseEvent[] = [];
    let split = buffer.indexOf("\n\n");
    while (split >= 0) {
      const parsed = parseSseBlock(buffer.slice(0, split));
      buffer = buffer.slice(split + 2);
      if (parsed) events.push(parsed);
      split = buffer.indexOf("\n\n");
    }
    if (flush && buffer.trim()) {
      const parsed = parseSseBlock(buffer);
      buffer = "";
      if (parsed) events.push(parsed);
    }
    return events;
  };
  return {
    push(chunk: string) {
      buffer += chunk;
      return take(false);
    },
    flush() {
      return take(true);
    },
  };
}

export function streamUnavailable(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  const row = record(error);
  if (!row) return false;
  const status = typeof row.status === "number" ? row.status : 0;
  const code = typeof row.code === "string" ? row.code : "";
  if (status === 404 || status === 405 || status === 501) return true;
  if (status === 0 && (code === "network" || code === "timeout")) return true;
  return code === "route_not_found" || code === "stream_unavailable";
}
