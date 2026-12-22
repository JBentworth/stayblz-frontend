import { api, ApiError } from "../../api";
import {
  hipAnalysisFallbackPrompt,
  hipAnalysisPayload,
  hipAnalysisRouteMissing,
  parseHipAnalysis,
  type HipAnalysisRequest,
  type HipAnalysisResult,
} from "./hipAnalysis";

const PROMPT_CAP = 2000;
const POLL_MS = 2500;
const POLL_LIMIT_MS = 55_000;

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function hipAnalysisWaitError(error: unknown) {
  if (error instanceof ApiError && (error.code === "network" || error.status === 0 || error.status === 504 || error.status === 502)) {
    return "This hip is taking longer than usual. The catalog notes are still shown. Try again to keep waiting.";
  }
  if (error instanceof Error && /still being researched|longer than usual/i.test(error.message)) return error.message;
  return error instanceof Error ? error.message : "Stayblz AI could not finish this hip. Try again.";
}

export async function runHipAnalysis(
  input: HipAnalysisRequest,
  options?: { longWait?: boolean; onUpdate?: (result: HipAnalysisResult) => void },
): Promise<HipAnalysisResult | null> {
  const payload = hipAnalysisPayload(input);
  try {
    const started = parseHipAnalysis(await api.post<unknown>("/api/ai/hip-analysis", payload));
    if (!started) return null;
    options?.onUpdate?.(started);
    if (started.jobStatus !== "running" || !started.jobId) return started;
    const deadline = Date.now() + (options?.longWait ? POLL_LIMIT_MS : 45_000);
    while (Date.now() < deadline) {
      await wait(POLL_MS);
      const next = parseHipAnalysis(await api.get<unknown>(`/api/ai/hip-analysis/${encodeURIComponent(started.jobId)}`));
      if (!next) continue;
      options?.onUpdate?.(next);
      if (next.jobStatus !== "running") return next;
    }
    throw new Error("This hip is still being researched. Try again to keep waiting.");
  } catch (error) {
    if (!hipAnalysisRouteMissing(error)) throw error;
    const prompt = hipAnalysisFallbackPrompt(input);
    const context = input.catalogPageText.trim().slice(0, PROMPT_CAP);
    return parseHipAnalysis(await api.post<unknown>("/api/ai/barn-copilot", context ? { prompt, context } : { prompt }));
  }
}
