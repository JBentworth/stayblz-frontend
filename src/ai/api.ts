import { api } from "../api";
import { isMissingRoute, parseResult, parseStatus, parseUsage, toolById, type AiResult, type AiStatus, type AiUsage, type ToolId } from "./contract";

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
    return parseResult(await api.post<unknown>(endpoint, body));
  },
};
