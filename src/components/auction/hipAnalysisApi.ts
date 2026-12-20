import { api } from "../../api";
import {
  hipAnalysisFallbackPrompt,
  hipAnalysisPayload,
  hipAnalysisRouteMissing,
  parseHipAnalysis,
  type HipAnalysisRequest,
  type HipAnalysisResult,
} from "./hipAnalysis";

const PROMPT_CAP = 2000;

export async function runHipAnalysis(input: HipAnalysisRequest): Promise<HipAnalysisResult | null> {
  const payload = hipAnalysisPayload(input);
  try {
    return parseHipAnalysis(await api.post<unknown>("/api/ai/hip-analysis", payload));
  } catch (error) {
    if (!hipAnalysisRouteMissing(error)) throw error;
    const prompt = hipAnalysisFallbackPrompt(input);
    const context = input.catalogPageText.trim().slice(0, PROMPT_CAP);
    return parseHipAnalysis(await api.post<unknown>("/api/ai/barn-copilot", context ? { prompt, context } : { prompt }));
  }
}
