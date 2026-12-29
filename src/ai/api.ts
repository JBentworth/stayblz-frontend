import { api, ApiError } from "../api";
import { briefingHasVisibleContent, isMissingRoute, parseResult, parseStatus, parseUsage, toolById, type AiResult, type AiStatus, type AiUsage, type ToolId } from "./contract";

/** Stayblz AI runs can outlast the default 45 s request limit. Listing drafts use 35 s. */
export const AI_RUN_TIMEOUT_MS = 60_000;
/** Structured race briefings are model work and can run past the default 45 s request limit. */
export const RACE_BRIEFING_TIMEOUT_MS = 90_000;

export const aiApi = {
  status: async (): Promise<AiStatus | null> => parseStatus(await api.get<unknown>("/api/ai/status", { background: true })),
  usage: async (): Promise<AiUsage | null | "missing"> => {
    try {
      return parseUsage(await api.get<unknown>("/api/ai/usage"));
    } catch (error) {
      if (isMissingRoute(error)) return "missing";
      throw error;
    }
  },
  consent: async (consentVersion: string): Promise<AiStatus | null> =>
    parseStatus(await api.post<unknown>("/api/ai/consent", consentVersion ? { accepted: true, consentVersion } : { accepted: true })),
  run: async (tool: ToolId, body: Record<string, unknown>): Promise<AiResult | null> => {
    const endpoint = toolById(tool)?.endpoint;
    if (!endpoint) return null;
    const timeoutMs = tool === "race-briefing" ? RACE_BRIEFING_TIMEOUT_MS : AI_RUN_TIMEOUT_MS;
    try {
      return parseResult(await api.post<unknown>(endpoint, body, { timeoutMs }));
    } catch (error) {
      if (tool !== "race-briefing" || !(error instanceof ApiError)) throw error;
      const fallback = parseResult(error.details);
      if (fallback && briefingHasVisibleContent(fallback)) return fallback;
      throw error;
    }
  },
};
