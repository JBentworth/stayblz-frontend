import { AI_INCLUDED_RUNS, type AiStatus, type AiUsage } from "./contract";

/** Usage stays quiet until the member is close to the included runs, or already over. */
export function usageNearLimit(usage: AiUsage | null, status: AiStatus | null): boolean {
  if (!usage && !status?.usage) return false;
  const row = usage ?? status?.usage ?? null;
  if (!row) return false;
  const included = row.included ?? status?.includedRuns ?? AI_INCLUDED_RUNS;
  const used = row.used;
  const remaining = row.remaining ?? (used != null ? Math.max(0, included - used) : null);
  if ((row.overage ?? 0) > 0) return true;
  if (remaining != null && remaining <= 10) return true;
  if (used != null && included > 0 && used / included >= 0.9) return true;
  return false;
}
