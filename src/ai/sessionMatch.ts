import type { AiResult } from "./contract";

const KEY = "stayblz.ai.stallion-match.v1";
const VALUE_KEYS = ["stallion", "mare", "sire", "damSire", "breed"] as const;

export type StallionMatchSession = {
  values: Record<string, string>;
  mareId: string;
  result: AiResult;
};

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function matchValues(source: Record<string, unknown> | Record<string, string> | null): Record<string, string> {
  const values: Record<string, string> = {};
  if (!source) return values;
  for (const key of VALUE_KEYS) {
    const value = source[key];
    if (typeof value === "string" && value.trim()) values[key] = value;
  }
  return values;
}

export function readStallionMatchSession(): StallionMatchSession | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = record(JSON.parse(raw));
    const result = record(parsed?.result);
    if (!parsed || !result) return null;
    return {
      values: matchValues(record(parsed.values)),
      mareId: typeof parsed.mareId === "string" ? parsed.mareId : "",
      result: result as AiResult,
    };
  } catch {
    return null;
  }
}

export function writeStallionMatchSession(session: StallionMatchSession) {
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({
        values: matchValues(session.values),
        mareId: session.mareId,
        result: session.result,
      }),
    );
  } catch {
    /* A full session store still keeps the in-memory result for this visit. */
  }
}
