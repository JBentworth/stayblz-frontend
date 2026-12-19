import type { AiResult } from "./contract";

const KEY = "stayblz.ai.stallion-match.v1";

export type StallionMatchSession = {
  values: Record<string, string>;
  mareId: string;
  result: AiResult;
};

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function readStallionMatchSession(): StallionMatchSession | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = record(JSON.parse(raw));
    const result = record(parsed?.result);
    if (!parsed || !result) return null;
    const values: Record<string, string> = {};
    const bag = record(parsed.values);
    if (bag) {
      for (const [key, value] of Object.entries(bag)) {
        if (typeof value === "string") values[key] = value;
      }
    }
    return {
      values,
      mareId: typeof parsed.mareId === "string" ? parsed.mareId : "",
      result: result as AiResult,
    };
  } catch {
    return null;
  }
}

export function writeStallionMatchSession(session: StallionMatchSession) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    /* A full session store still keeps the in-memory result for this visit. */
  }
}
