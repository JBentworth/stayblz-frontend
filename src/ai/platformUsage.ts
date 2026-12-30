import { humanizeAiLabel } from "./labels";

export type PlatformFeatureRow = {
  feature: string;
  label: string;
  runs: number | null;
  accounts: number | null;
  repeatAccounts: number | null;
  followedByInvoice: number | null | undefined;
  followedByListing: number | null | undefined;
  followedByStallionSaveOrInquiry: number | null | undefined;
  scoredBriefings: number | null | undefined;
  topPickWinPct: number | null | undefined;
};

export type PlatformUsage = {
  accounts: number | null;
  runs: number | null;
  creditsUsed: number | null;
  overageCentsAccrued: number | null;
  features: PlatformFeatureRow[];
};

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function optionalNum(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return num(value);
}

function featureLabel(feature: string): string {
  if (feature === "sale_hip_analyze" || feature === "sale-hip-analyze" || feature === "sale_hip") return "Hip analysis";
  return humanizeAiLabel(feature) || feature;
}

/** Admin-only platform totals from GET /api/ai/usage. Missing fields stay null. */
export function parsePlatformUsage(value: unknown): PlatformUsage | null {
  const root = record(value);
  const platform = record(root?.platform);
  if (!platform) return null;
  const outcomes = record(platform.outcomes);
  const outcomeRows = Array.isArray(outcomes?.features) ? outcomes.features : [];
  const byFeature = Array.isArray(platform.byFeature) ? platform.byFeature : [];
  const features = new Map<string, PlatformFeatureRow>();

  const ensure = (feature: string): PlatformFeatureRow => {
    const current = features.get(feature);
    if (current) return current;
    const next: PlatformFeatureRow = {
      feature,
      label: featureLabel(feature),
      runs: null,
      accounts: null,
      repeatAccounts: null,
      followedByInvoice: undefined,
      followedByListing: undefined,
      followedByStallionSaveOrInquiry: undefined,
      scoredBriefings: undefined,
      topPickWinPct: undefined,
    };
    features.set(feature, next);
    return next;
  };

  for (const row of byFeature) {
    const item = record(row);
    const feature = text(item?.feature ?? item?.id);
    if (!feature) continue;
    const next = ensure(feature);
    next.runs = num(item?.runs ?? item?.creditsUsed);
  }

  for (const row of outcomeRows) {
    const item = record(row);
    const feature = text(item?.feature ?? item?.id);
    if (!feature) continue;
    const next = ensure(feature);
    if (next.runs == null) next.runs = num(item?.runs);
    next.accounts = num(item?.accounts);
    next.repeatAccounts = num(item?.repeatAccounts);
    next.followedByInvoice = optionalNum(item?.followedByInvoice);
    next.followedByListing = optionalNum(item?.followedByListing);
    next.followedByStallionSaveOrInquiry = optionalNum(item?.followedByStallionSaveOrInquiry);
    next.scoredBriefings = optionalNum(item?.scoredBriefings);
    next.topPickWinPct = optionalNum(item?.topPickWinPct);
  }

  return {
    accounts: num(platform.accounts),
    runs: num(platform.runs),
    creditsUsed: num(platform.creditsUsed),
    overageCentsAccrued: num(platform.overageCentsAccrued),
    features: [...features.values()],
  };
}

export function unavailable(value: number | null | undefined): string {
  return value == null ? "Unavailable" : String(value);
}

function countWord(value: number | null, one: string, many: string): string {
  if (value == null) return `Unavailable ${many}`;
  return `${value} ${value === 1 ? one : many}`;
}

export function platformSummary(runs: number | null, accounts: number | null): string {
  return `${countWord(runs, "run", "runs")} · ${countWord(accounts, "account", "accounts")}`;
}

export function runCount(value: number | null | undefined): string {
  if (value == null) return "Unavailable";
  return `${value} ${value === 1 ? "run" : "runs"}`;
}

/** Honest follow-on copy. Null stays Unavailable. A zero scored-briefing count hides the win rate. */
export function outcomeLine(row: PlatformFeatureRow): string {
  const ofRuns = (count: number | null | undefined, follow: string) => {
    if (count == null || row.runs == null) return "Unavailable";
    return `${count} of ${row.runs} ${row.runs === 1 ? "run" : "runs"} ${follow}`;
  };
  if (row.feature === "invoice_draft" || row.feature === "note-to-invoice") {
    return ofRuns(row.followedByInvoice, "followed by an invoice within 48 hours");
  }
  if (row.feature === "listing_writer" || row.feature === "listing") {
    return ofRuns(row.followedByListing, "followed by a listing within 48 hours");
  }
  if (row.feature === "stallion_match" || row.feature === "stallion-match") {
    return ofRuns(row.followedByStallionSaveOrInquiry, "followed by a stallion save or inquiry within 48 hours");
  }
  if (row.feature === "race_briefing" || row.feature === "race-briefing") {
    if (row.scoredBriefings == null) return "Unavailable";
    if (row.scoredBriefings === 0) return "No scored briefings";
    const win = row.topPickWinPct == null ? "" : ` · top pick win ${row.topPickWinPct}%`;
    return `${row.scoredBriefings} scored ${row.scoredBriefings === 1 ? "briefing" : "briefings"}${win}`;
  }
  return "No follow-on count for this feature";
}
