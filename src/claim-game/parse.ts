/**
 * Claim Game payloads. Horses, pedigrees, prices, and Danny's notes are read from the API.
 * A missing field stays blank. Nothing here invents a runner, a black-type line, or a vet check.
 */
import { fmtDateTime, fmtDayOrDate, fmtTime } from "../appTime";

export const OPTIONAL_CAUTION = "Maiden-optional — confirm claim eligibility";

export type TierId = "all" | "50" | "25" | "10" | "u10";
export type SexId = "all" | "fm" | "cg";
export type PipelineStatus = "new" | "shortlisted" | "watching" | "claimed" | "dismissed";
export type StatusFilter = "all" | PipelineStatus;

export type Filters = {
  tier: TierId;
  sex: SexId;
  status: StatusFilter;
  optionalOnly: boolean;
  track: string;
  targetStallion: string;
  notifyOnNewMatches: boolean;
  postTimeReminder: boolean;
  days: number | null;
};

export const DEFAULT_FILTERS: Filters = {
  tier: "all",
  sex: "all",
  status: "all",
  optionalOnly: false,
  track: "",
  targetStallion: "",
  notifyOnNewMatches: false,
  postTimeReminder: false,
  days: null,
};

export const PRICE_TIERS: { id: TierId; label: string; min: number | null; max: number | null }[] = [
  { id: "all", label: "All", min: null, max: null },
  { id: "50", label: "$50k+", min: 50000, max: null },
  { id: "25", label: "$25k–$49k", min: 25000, max: 49999 },
  { id: "10", label: "$10k–$24k", min: 10000, max: 24999 },
  { id: "u10", label: "Under $10k", min: null, max: 9999 },
];

export const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "new", label: "New" },
  { id: "shortlisted", label: "Shortlisted" },
  { id: "watching", label: "Watching" },
  { id: "claimed", label: "Claimed" },
  { id: "dismissed", label: "Dismissed" },
];

export const STATUS_ACTIONS: { status: Exclude<PipelineStatus, "new">; label: string }[] = [
  { status: "shortlisted", label: "Shortlist" },
  { status: "watching", label: "Watch" },
  { status: "claimed", label: "Claimed" },
  { status: "dismissed", label: "Dismiss" },
];

export const SEX_FILTERS: { id: SexId; label: string; value: string }[] = [
  { id: "all", label: "All", value: "" },
  { id: "fm", label: "Fillies & Mares", value: "filly_mare" },
  { id: "cg", label: "Colts & Geldings", value: "colt_gelding" },
];

export type ScoutBrief = {
  id: string;
  summaryNotes: string;
  crossNotes: string;
  reEnteredNote: string;
  blackTypeNotes: string;
  sireBookNotes: string;
  riskNotes: string;
  scoutAgentName: string;
  publishedAt: string;
  equibaseUrl: string;
  status: string;
  managerNotes: string;
};

export type ClaimEntry = {
  id: string;
  horseName: string;
  sire: string;
  dam: string;
  damSire: string;
  pedigree: string;
  sex: string;
  claimingPrice: number | null;
  claimingLabel: string;
  isOptionalClaiming: boolean;
  optionalClaimNote: string;
  track: string;
  raceNumber: string;
  raceDate: string;
  postTime: string;
  postTimeLocal: string;
  postTimeZone: string;
  reEntered: boolean;
  salesChecked: boolean;
  vetChecked: boolean;
  communityHorseId: string;
  racingHorseId: string;
  formfavCode: "" | "gallops" | "harness";
  formfavRunnerId: number | null;
  briefId: string;
  status: PipelineStatus;
  managerNotes: string;
  scoutBrief: ScoutBrief | null;
};

export type ClaimReport = {
  id: string;
  label: string;
  date: string;
  publishedAt: string;
  racesScanned: number | null;
  horsesScanned: number | null;
  claimersScouted: number | null;
  shortlisted: number | null;
  watching: number | null;
  coverage: string;
  board: ClaimBoard | null;
};

export type DashboardKpis = {
  claimersScouted: number | null;
  racesScanned: number | null;
  horsesScanned: number | null;
  shortlisted: number | null;
  watching: number | null;
  tracked: number | null;
  latestAt: string;
};

export type ClaimTier = {
  label: string;
  minPrice: number | null;
  maxPrice: number | null;
  entries: ClaimEntry[];
};

export type ClaimBoard = {
  tiers: ClaimTier[];
  totalEntries: number;
  emptyReason: string;
  tracks: string[];
};

export type ClaimStatus = {
  available: boolean;
  hasAccess: boolean;
  hasConsent: boolean;
  hasPaymentMethod: boolean;
  /** Admin or owner comp. Skips the $99/month paywall. */
  complimentary: boolean;
  planName: string;
  priceCents: number | null;
  priceFormatted: string;
  interval: string;
  consentVersion: string;
  consentText: string;
  billingReturnPath: string;
};

export type ScoutingProfile = {
  filters: Filters;
};

export type WatchItem = {
  id: string;
  entryId: string;
  horseName: string;
  postTimeAlert: boolean;
  stallionCrossNote: string;
  salesChecked: boolean;
  vetChecked: boolean;
  notes: string;
  entry: ClaimEntry;
};

export type TrackedHorse = {
  id: string;
  name: string;
  communityHorseId: string;
  racingHorseId: string;
  formfavName: string;
  formfavCode: string;
};

const EMPTY_BRIEF: ScoutBrief = {
  id: "",
  summaryNotes: "",
  crossNotes: "",
  reEnteredNote: "",
  blackTypeNotes: "",
  sireBookNotes: "",
  riskNotes: "",
  scoutAgentName: "",
  publishedAt: "",
  equibaseUrl: "",
  status: "",
  managerNotes: "",
};

export function pipelineStatus(value: unknown): PipelineStatus | "" {
  const token = str(value).toLowerCase().replace(/[\s-]+/g, "_");
  if (token === "new") return "new";
  if (token === "shortlist" || token === "shortlisted") return "shortlisted";
  if (token === "watch" || token === "watching") return "watching";
  if (token === "claim" || token === "claimed") return "claimed";
  if (token === "dismiss" || token === "dismissed") return "dismissed";
  return "";
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function str(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function pick(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = str(obj[key]);
    if (value) return value;
  }
  return "";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function flag(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === "true";
}

function httpUrl(value: unknown): string {
  const raw = str(value);
  if (!/^https?:\/\//i.test(raw)) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.toString();
  } catch {
    return "";
  }
}

export function money(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits });
}

export function isDanny(brief: ScoutBrief | null): boolean {
  return brief?.scoutAgentName.trim().toLowerCase() === "danny";
}

export function briefVisible(brief: ScoutBrief | null): boolean {
  if (!brief) return false;
  return Boolean(
    brief.summaryNotes ||
      brief.crossNotes ||
      brief.reEnteredNote ||
      brief.blackTypeNotes ||
      brief.sireBookNotes ||
      brief.riskNotes ||
      brief.scoutAgentName ||
      brief.publishedAt ||
      brief.equibaseUrl ||
      brief.id ||
      brief.status ||
      brief.managerNotes,
  );
}

function readBrief(value: unknown, idKeys: string[]): ScoutBrief | null {
  const obj = record(value);
  if (!obj) return null;
  const brief: ScoutBrief = {
    id: pick(obj, idKeys),
    summaryNotes: pick(obj, ["summaryNotes", "summary_notes"]),
    crossNotes: pick(obj, ["crossNotes", "cross_notes", "crossCheck", "cross_check", "stallionCrossNote", "stallion_cross_note"]),
    reEnteredNote: pick(obj, ["reEnteredNote", "re_entered_note"]),
    blackTypeNotes: pick(obj, ["blackTypeNotes", "black_type_notes", "blackType", "black_type"]),
    sireBookNotes: pick(obj, ["sireBookNotes", "sire_book_notes", "sireBook", "sire_book"]),
    riskNotes: pick(obj, ["riskNotes", "risk_notes", "risk"]),
    scoutAgentName: pick(obj, ["scoutAgentName", "scout_agent_name", "agentName", "agent"]),
    publishedAt: pick(obj, ["publishedAt", "published_at"]),
    equibaseUrl: httpUrl(obj.equibaseUrl ?? obj.equibase_url),
    status: pipelineStatus(obj.status),
    managerNotes: pick(obj, ["managerNotes", "manager_notes", "barnNotes", "barn_notes"]),
  };
  return briefVisible(brief) ? brief : null;
}

function mergeBrief(left: ScoutBrief | null, right: ScoutBrief | null): ScoutBrief | null {
  if (!left) return right;
  if (!right) return left;
  const next: ScoutBrief = { ...EMPTY_BRIEF };
  (Object.keys(EMPTY_BRIEF) as (keyof ScoutBrief)[]).forEach((key) => {
    next[key] = left[key] || right[key];
  });
  return briefVisible(next) ? next : null;
}

function formfavCode(value: string): "" | "gallops" | "harness" {
  const code = value.toLowerCase();
  return code === "gallops" || code === "harness" ? code : "";
}

function claimingPrice(obj: Record<string, unknown>): number | null {
  const dollars = num(obj.claimingPrice ?? obj.claimPrice ?? obj.claiming_price ?? obj.claim_price);
  if (dollars != null) return dollars;
  const cents = num(obj.claimingPriceCents ?? obj.claiming_price_cents);
  return cents == null ? null : cents / 100;
}

export function parseEntry(value: unknown): ClaimEntry | null {
  const obj = record(value);
  if (!obj) return null;
  const horse = record(obj.horse);
  const horseName = pick(obj, ["horseName", "horse_name", "name"]) || (horse ? pick(horse, ["name", "horseName"]) : "");
  if (!horseName) return null;
  const sire = pick(obj, ["sire"]) || (horse ? pick(horse, ["sire"]) : "");
  const dam = pick(obj, ["dam"]) || (horse ? pick(horse, ["dam"]) : "");
  const damSire = pick(obj, ["damSire", "dam_sire", "damsire"]) || (horse ? pick(horse, ["damSire", "dam_sire", "damsire"]) : "");
  const pedigree = pick(obj, ["pedigree", "pedigreeLine", "pedigree_line"]);
  const formfav = record(obj.formfav);
  const code = formfavCode(pick(obj, ["formfavCode", "formfav_code"]) || (formfav ? pick(formfav, ["code"]) : ""));
  const runner = num(obj.formfavRunnerId ?? obj.formfav_runner_id ?? formfav?.runnerId);
  const optional = flag(obj.isOptionalClaiming ?? obj.is_optional_claiming ?? obj.optionalClaiming ?? obj.optional_claiming ?? obj.maidenOptional);
  const note = pick(obj, ["optionalClaimNote", "optional_claim_note", "caution"]);
  const id = pick(obj, ["id", "entryId", "entry_id"]) || [horseName, pick(obj, ["track", "trackName"]), pick(obj, ["raceNumber", "race_number", "race"]), pick(obj, ["raceDate", "race_date", "date"])].filter(Boolean).join("|");
  const nested = readBrief(obj.scoutBrief ?? obj.scout_brief, ["id", "briefId", "brief_id", "scoutBriefId", "scout_brief_id"]);
  const flat = readBrief(obj, ["scoutBriefId", "scout_brief_id", "briefId", "brief_id"]);
  const scoutBrief = mergeBrief(nested, flat);
  const status = pipelineStatus(obj.status) || pipelineStatus(scoutBrief?.status) || "new";
  return {
    id,
    horseName,
    sire,
    dam,
    damSire,
    pedigree,
    sex: pick(obj, ["sex"]),
    claimingPrice: claimingPrice(obj),
    claimingLabel: pick(obj, ["claimingLabel", "claiming_label", "claimTag", "claim_tag"]),
    isOptionalClaiming: optional,
    optionalClaimNote: optional ? note || OPTIONAL_CAUTION : "",
    track: pick(obj, ["track", "trackName", "track_name"]),
    raceNumber: pick(obj, ["raceNumber", "race_number", "race"]),
    raceDate: pick(obj, ["raceDate", "race_date", "date"]),
    postTime: pick(obj, ["postTime", "post_time"]),
    postTimeLocal: pick(obj, ["postTimeLocal", "post_time_local", "localPostTime", "local_post_time"]),
    postTimeZone: pick(obj, ["postTimeZone", "post_time_zone", "timezone", "timeZone"]),
    reEntered: flag(obj.reEntered ?? obj.re_entered),
    salesChecked: flag(obj.salesChecked ?? obj.sales_checked),
    vetChecked: flag(obj.vetChecked ?? obj.vet_checked),
    communityHorseId: pick(obj, ["communityHorseId", "community_horse_id"]),
    racingHorseId: pick(obj, ["racingHorseId", "racing_horse_id"]),
    formfavCode: code,
    formfavRunnerId: runner,
    briefId: scoutBrief?.id || pick(obj, ["scoutBriefId", "scout_brief_id", "briefId", "brief_id"]),
    status,
    managerNotes: pick(obj, ["managerNotes", "manager_notes", "barnNotes", "barn_notes"]) || scoutBrief?.managerNotes || "",
    scoutBrief,
  };
}

function briefCarrier(value: unknown): { entryId: string; horseName: string; brief: ScoutBrief; raw: Record<string, unknown> } | null {
  const obj = record(value);
  if (!obj) return null;
  const brief = readBrief(obj.scoutBrief ?? obj.scout_brief ?? obj, ["id", "briefId", "brief_id", "scoutBriefId", "scout_brief_id"]);
  if (!brief) return null;
  const horse = record(obj.horse);
  return {
    entryId: pick(obj, ["entryId", "entry_id", "id"]),
    horseName: pick(obj, ["horseName", "horse_name", "name"]) || (horse ? pick(horse, ["name"]) : ""),
    brief,
    raw: obj,
  };
}

function sameHorse(entryId: string, horseName: string, entry: ClaimEntry): boolean {
  if (entryId && entry.id && entryId === entry.id) return true;
  if (entryId && entry.id && entryId !== entry.id) return false;
  return Boolean(horseName && entry.horseName && horseName.toLowerCase() === entry.horseName.toLowerCase());
}

export function parseBoard(value: unknown): ClaimBoard | null {
  const obj = record(value);
  if (!obj) return null;
  const rawTiers = obj.tiers;
  if (!Array.isArray(rawTiers) && typeof obj.totalEntries !== "number" && !str(obj.emptyReason ?? obj.empty_reason)) return null;
  const tracks = new Set<string>();
  (Array.isArray(obj.tracks) ? obj.tracks : []).forEach((track) => {
    const name = str(track);
    if (name) tracks.add(name);
  });
  const tiers: ClaimTier[] = (Array.isArray(rawTiers) ? rawTiers : []).map((tier) => {
    const row = record(tier) ?? {};
    const minPrice = num(row.minPrice ?? row.min_price);
    const maxPrice = num(row.maxPrice ?? row.max_price);
    const entries = (Array.isArray(row.entries) ? row.entries : []).map(parseEntry).filter((entry): entry is ClaimEntry => entry !== null);
    const briefs = (Array.isArray(row.briefs) ? row.briefs : Array.isArray(row.publishedBriefs) ? row.publishedBriefs : Array.isArray(row.published_briefs) ? row.published_briefs : [])
      .map(briefCarrier)
      .filter((item): item is NonNullable<typeof item> => item !== null);
    const used = new Set<number>();
    const merged = entries.map((entry) => {
      const hit = briefs.findIndex((item, index) => !used.has(index) && sameHorse(item.entryId, item.horseName, entry));
      if (hit < 0) return entry;
      used.add(hit);
      return { ...entry, scoutBrief: mergeBrief(entry.scoutBrief, briefs[hit].brief) };
    });
    briefs.forEach((item, index) => {
      if (used.has(index) || !item.horseName) return;
      const parsed = parseEntry(item.raw);
      if (!parsed) return;
      merged.push({ ...parsed, scoutBrief: mergeBrief(parsed.scoutBrief, item.brief) });
    });
    merged.forEach((entry) => {
      if (entry.track) tracks.add(entry.track);
    });
    return {
      label: pick(row, ["label"]) || tierLabel(minPrice, maxPrice),
      minPrice,
      maxPrice,
      entries: merged,
    };
  });
  const counted = tiers.reduce((sum, tier) => sum + tier.entries.length, 0);
  const reported = num(obj.totalEntries ?? obj.total_entries);
  return {
    tiers,
    totalEntries: reported ?? counted,
    emptyReason: str(obj.emptyReason ?? obj.empty_reason),
    tracks: [...tracks].sort((a, b) => a.localeCompare(b)),
  };
}

function tierLabel(min: number | null, max: number | null): string {
  if (min == null && max == null) return "Claiming entries";
  if (min == null && max != null) return `Up to ${money(max)}`;
  if (min != null && max == null) return `${money(min)} and up`;
  return `${money(min!)}–${money(max!)}`;
}

export function pedigreeLine(entry: ClaimEntry): string {
  if (entry.pedigree) return entry.pedigree;
  const cross = entry.sire && entry.dam ? `${entry.sire} × ${entry.dam}` : entry.sire || entry.dam;
  if (entry.damSire) return cross ? `${cross}, by ${entry.damSire}` : `by ${entry.damSire}`;
  return cross;
}

export function claimTag(entry: ClaimEntry): string {
  if (entry.claimingLabel) return entry.claimingLabel;
  if (entry.claimingPrice == null) return "";
  return `CLAIM FOR ${money(entry.claimingPrice)}`;
}

export function scheduleLine(entry: ClaimEntry): string {
  const parts: string[] = [];
  if (entry.track) parts.push(entry.track);
  if (entry.raceNumber) parts.push(/^race\b/i.test(entry.raceNumber) ? entry.raceNumber : `Race ${entry.raceNumber}`);
  if (entry.raceDate) {
    const day = fmtDayOrDate(entry.raceDate);
    if (day) parts.push(day);
  }
  const local = entry.postTimeLocal.trim();
  const raw = local || entry.postTime.trim();
  if (raw && !raw.includes("T")) parts.push(entry.postTimeZone ? `${raw} ${entry.postTimeZone}` : raw);
  else if (entry.postTime) {
    const time = fmtTime(entry.postTime);
    if (time) parts.push(`${time} MT`);
  }
  return parts.join(" · ");
}

export function publishedLabel(iso: string): string {
  if (!iso) return "";
  return fmtDateTime(iso) || iso;
}

export function uncheckedLabel(salesChecked: boolean, vetChecked: boolean): string {
  if (!salesChecked && !vetChecked) return "Not checked: sales, vet";
  if (!salesChecked) return "Not checked: sales";
  if (!vetChecked) return "Not checked: vet";
  return "";
}

export function emptyCopy(reason: string, filtered: boolean): { title: string; body: string } {
  const text = reason.trim();
  if (text && !/^no results\.?$/i.test(text)) return { title: "Nothing matches on the board", body: text };
  if (filtered) {
    return {
      title: "No claiming entries match",
      body: "No upcoming claiming or optional-claiming entries match these filters. Widen the price, sex, track, or stallion. This board is not filled with sample horses.",
    };
  }
  return {
    title: "No upcoming claiming entries",
    body: "Claiming and optional-claiming entries show up here when the race office publishes them. Nothing on this page is a sample horse.",
  };
}

export function priceLine(status: ClaimStatus): string {
  if (status.priceFormatted) return status.priceFormatted;
  if (status.priceCents != null) return money(status.priceCents / 100);
  return "";
}

/** Stayblz Claim Game subscription. Owner decision: $99/month. */
export const CLAIM_GAME_PRICE = "$99/month";

export function subscriptionPrice(status: ClaimStatus): string {
  const formatted = status.priceFormatted.trim();
  const monthly = /month/i.test(status.interval) || /month/i.test(formatted);
  if (/\$\s*99(?:\.00)?\s*\/\s*month/i.test(formatted)) return CLAIM_GAME_PRICE;
  if ((status.priceCents === 9900 || formatted === "$99" || formatted === "$99.00") && (monthly || !status.interval)) return CLAIM_GAME_PRICE;
  if (formatted && monthly && !/month/i.test(formatted)) return `${formatted.replace(/\s*per month/i, "").trim()}/month`;
  if (status.priceCents != null && monthly) return `${money(status.priceCents / 100)}/month`;
  if (formatted) return formatted;
  if (status.priceCents != null) return money(status.priceCents / 100);
  return CLAIM_GAME_PRICE;
}

export function intervalWords(interval: string): string {
  const value = interval.trim().toLowerCase();
  if (!value) return "";
  if (value === "month" || value === "monthly") return "per month";
  if (value === "year" || value === "yearly" || value === "annual") return "per year";
  if (value === "week" || value === "weekly") return "per week";
  return interval.trim();
}

export function billingHref(fromApi?: string): string {
  const fallback = "/billing/methods?returnTo=/claim-game";
  const raw = fromApi && fromApi.startsWith("/") && !fromApi.startsWith("//") && !fromApi.includes("://") ? fromApi : "/billing/methods";
  const split = raw.indexOf("?");
  const path = split >= 0 ? raw.slice(0, split) : raw;
  if (path !== "/billing/methods" && !path.startsWith("/billing/")) return fallback;
  const params = new URLSearchParams(split >= 0 ? raw.slice(split + 1) : "");
  if (!params.get("returnTo")) params.set("returnTo", "/claim-game");
  if (path === "/billing/methods" && params.get("returnTo") === "/claim-game") return "/billing/methods?returnTo=/claim-game";
  return `${path}?${params.toString()}`;
}

export function parseStatus(value: unknown): ClaimStatus | null {
  const obj = record(value);
  if (!obj) return null;
  if (typeof obj.available !== "boolean" && typeof obj.hasAccess !== "boolean" && typeof obj.has_access !== "boolean") return null;
  const available = obj.available === false ? false : true;
  return {
    available,
    hasAccess: flag(obj.hasAccess ?? obj.has_access),
    hasConsent: flag(obj.hasConsent ?? obj.has_consent),
    hasPaymentMethod: flag(obj.hasPaymentMethod ?? obj.has_payment_method),
    complimentary: flag(obj.complimentary),
    planName: pick(obj, ["planName", "plan_name"]),
    priceCents: num(obj.priceCents ?? obj.price_cents),
    priceFormatted: pick(obj, ["priceFormatted", "price_formatted"]),
    interval: pick(obj, ["interval"]),
    consentVersion: pick(obj, ["consentVersion", "consent_version"]),
    consentText: pick(obj, ["consentText", "consent_text"]),
    billingReturnPath: billingHref(pick(obj, ["billingReturnPath", "billing_return_path"])),
  };
}

function sexId(value: string): SexId {
  const token = value.toLowerCase().replace(/[\s-]+/g, "_");
  if (["fm", "filly_mare", "fillies", "fillies_and_mares", "mares", "female"].includes(token)) return "fm";
  if (["cg", "colt_gelding", "colts", "colts_and_geldings", "geldings", "male"].includes(token)) return "cg";
  return "all";
}

function tierId(value: string, min: number | null, max: number | null): TierId {
  if (PRICE_TIERS.some((tier) => tier.id === value)) return value as TierId;
  const exact = PRICE_TIERS.find((tier) => tier.id !== "all" && tier.min === min && tier.max === max);
  if (exact) return exact.id;
  if (min == null && max != null && max < 10000) return "u10";
  if (min != null && max == null && min >= 50000) return "50";
  if (min != null && min >= 25000 && min < 50000) return "25";
  if (min != null && min >= 10000 && min < 25000) return "10";
  return "all";
}

function statusFilter(value: string): StatusFilter {
  const status = pipelineStatus(value);
  return status || "all";
}

export function parseProfile(value: unknown): ScoutingProfile | null {
  const root = record(value);
  if (!root) return null;
  const obj = record(root.profile) ?? root;
  const keys = ["minPrice", "min_price", "maxPrice", "max_price", "sex", "track", "targetStallion", "target_stallion", "notifyOnNewMatches", "notify_on_new_matches", "postTimeReminder", "post_time_reminder", "priceTier", "price_tier", "days", "status", "optionalOnly", "optionalClaiming"];
  if (!keys.some((key) => key in obj)) return null;
  const min = num(obj.minPrice ?? obj.min_price);
  const max = num(obj.maxPrice ?? obj.max_price);
  const days = num(obj.days);
  return {
    filters: {
      tier: tierId(pick(obj, ["priceTier", "price_tier"]), min, max),
      sex: sexId(pick(obj, ["sex"])),
      status: statusFilter(pick(obj, ["status"])),
      optionalOnly: flag(obj.optionalOnly ?? obj.optionalClaiming ?? obj.optional_claiming),
      track: pick(obj, ["track"]),
      targetStallion: pick(obj, ["targetStallion", "target_stallion"]),
      notifyOnNewMatches: flag(obj.notifyOnNewMatches ?? obj.notify_on_new_matches),
      postTimeReminder: flag(obj.postTimeReminder ?? obj.post_time_reminder),
      days: days != null && days > 0 ? Math.min(366, Math.round(days)) : null,
    },
  };
}

export function boardQuery(filters: Filters, reportId = ""): string {
  const params = new URLSearchParams();
  if (reportId) params.set("reportId", reportId);
  const tier = PRICE_TIERS.find((item) => item.id === filters.tier) ?? PRICE_TIERS[0];
  if (tier.min != null) params.set("minPrice", String(tier.min));
  if (tier.max != null) params.set("maxPrice", String(tier.max));
  const sex = SEX_FILTERS.find((item) => item.id === filters.sex)?.value ?? "";
  if (sex) params.set("sex", sex);
  if (filters.track.trim()) params.set("track", filters.track.trim());
  if (filters.targetStallion.trim()) params.set("targetStallion", filters.targetStallion.trim());
  if (filters.days != null) params.set("days", String(filters.days));
  return params.toString();
}

export function profileBody(filters: Filters): Record<string, unknown> {
  const tier = PRICE_TIERS.find((item) => item.id === filters.tier) ?? PRICE_TIERS[0];
  const sex = SEX_FILTERS.find((item) => item.id === filters.sex)?.value ?? "";
  return {
    priceTier: filters.tier,
    minPrice: tier.min,
    maxPrice: tier.max,
    sex,
    status: filters.status,
    optionalOnly: filters.optionalOnly,
    track: filters.track.trim(),
    targetStallion: filters.targetStallion.trim(),
    notifyOnNewMatches: filters.notifyOnNewMatches,
    postTimeReminder: filters.postTimeReminder,
    ...(filters.days != null ? { days: filters.days } : {}),
  };
}

export function filtersActive(filters: Filters, search = ""): boolean {
  return filters.tier !== "all" || filters.sex !== "all" || filters.status !== "all" || filters.optionalOnly || Boolean(filters.track.trim() || filters.targetStallion.trim() || search.trim());
}

export function inPriceTier(price: number | null, tier: TierId): boolean {
  if (tier === "all") return true;
  if (price == null) return false;
  const band = PRICE_TIERS.find((item) => item.id === tier);
  if (!band) return true;
  if (band.min != null && price < band.min) return false;
  if (band.max != null && price > band.max) return false;
  return true;
}

function sexBucket(sex: string): SexId | "" {
  const value = sex.toLowerCase();
  if (/filly|mare/.test(value)) return "fm";
  if (/colt|gelding|ridgling|\bhorse\b/.test(value)) return "cg";
  return "";
}

export function passesFilters(entry: ClaimEntry, filters: Filters, search = ""): boolean {
  if (filters.status !== "all" && entry.status !== filters.status) return false;
  if (filters.optionalOnly && !entry.isOptionalClaiming) return false;
  if (!inPriceTier(entry.claimingPrice, filters.tier)) return false;
  if (filters.track.trim() && entry.track.toLowerCase() !== filters.track.trim().toLowerCase()) return false;
  const bucket = sexBucket(entry.sex);
  if (filters.sex !== "all" && bucket && bucket !== filters.sex) return false;
  const stallion = filters.targetStallion.trim().toLowerCase();
  if (stallion) {
    const blob = [entry.sire, entry.dam, entry.damSire, entry.pedigree, entry.scoutBrief?.crossNotes, entry.scoutBrief?.summaryNotes].join(" ").toLowerCase();
    if (!blob.includes(stallion)) return false;
  }
  const needle = search.trim().toLowerCase();
  if (needle) {
    const blob = [entry.horseName, entry.sire, entry.dam, entry.damSire, entry.track].join(" ").toLowerCase();
    if (!blob.includes(needle)) return false;
  }
  return true;
}

function watchEntry(obj: Record<string, unknown>, horseName: string): ClaimEntry {
  const parsed = parseEntry({ ...obj, horseName, name: horseName });
  if (parsed) return parsed;
  return {
    id: pick(obj, ["entryId", "entry_id", "id"]) || horseName,
    horseName,
    sire: "",
    dam: "",
    damSire: "",
    pedigree: "",
    sex: "",
    claimingPrice: null,
    claimingLabel: "",
    isOptionalClaiming: false,
    optionalClaimNote: "",
    track: "",
    raceNumber: "",
    raceDate: "",
    postTime: "",
    postTimeLocal: "",
    postTimeZone: "",
    reEntered: false,
    salesChecked: false,
    vetChecked: false,
    communityHorseId: "",
    racingHorseId: "",
    formfavCode: "",
    formfavRunnerId: null,
    briefId: "",
    status: "new",
    managerNotes: "",
    scoutBrief: readBrief(obj.scoutBrief ?? obj.scout_brief ?? obj, ["id", "briefId", "brief_id", "scoutBriefId", "scout_brief_id"]),
  };
}

export function parseWatchlist(value: unknown): WatchItem[] | null {
  const obj = record(value);
  const list = Array.isArray(value) ? value : obj ? obj.watchlist ?? obj.items ?? obj.horses ?? obj.entries : null;
  if (!Array.isArray(list)) return null;
  return list.flatMap((item) => {
    const row = record(item);
    if (!row) return [];
    const nested = record(row.entry) ?? record(row.horse);
    const horseName = pick(row, ["horseName", "horse_name", "name"]) || (nested ? pick(nested, ["horseName", "name"]) : "");
    if (!horseName) return [];
    const source = nested ? { ...nested, ...row, horseName } : { ...row, horseName };
    const entry = watchEntry(source, horseName);
    const id = pick(row, ["id"]) || entry.id;
    return [{
      id,
      entryId: pick(row, ["entryId", "entry_id"]) || entry.id,
      horseName,
      postTimeAlert: flag(row.postTimeAlert ?? row.post_time_alert ?? row.alert),
      stallionCrossNote: pick(row, ["stallionCrossNote", "stallion_cross_note", "crossNote"]),
      salesChecked: flag(row.salesChecked ?? row.sales_checked),
      vetChecked: flag(row.vetChecked ?? row.vet_checked),
      notes: pick(row, ["notes", "personalNotes", "personal_notes"]),
      entry: { ...entry, id: pick(row, ["entryId", "entry_id"]) || entry.id, salesChecked: flag(row.salesChecked ?? row.sales_checked ?? entry.salesChecked), vetChecked: flag(row.vetChecked ?? row.vet_checked ?? entry.vetChecked) },
    }];
  });
}

export function watchFor(entry: ClaimEntry, items: WatchItem[]): WatchItem | null {
  const byId = items.find((item) => item.entryId === entry.id || item.id === entry.id);
  if (byId) return byId;
  return items.find((item) => item.horseName.toLowerCase() === entry.horseName.toLowerCase() && item.entry.raceDate === entry.raceDate && item.entry.raceNumber === entry.raceNumber) ?? null;
}

export function parseVirtualList(value: unknown): TrackedHorse[] | null {
  const obj = record(value);
  const list = Array.isArray(value) ? value : obj ? obj.horses ?? obj.items : null;
  if (!Array.isArray(list)) return null;
  return list.flatMap((item) => {
    const row = record(item);
    if (!row) return [];
    const id = pick(row, ["id"]);
    const name = pick(row, ["name", "horseName"]);
    if (!id || !name) return [];
    const formfav = record(row.formfav);
    return [{
      id,
      name,
      communityHorseId: pick(row, ["communityHorseId", "community_horse_id"]),
      racingHorseId: pick(row, ["racingHorseId", "racing_horse_id"]),
      formfavName: formfav ? pick(formfav, ["name"]) : "",
      formfavCode: formfav ? pick(formfav, ["code"]) : "",
    }];
  });
}

export function matchTracked(entry: ClaimEntry, horses: TrackedHorse[]): string {
  if (entry.communityHorseId) return horses.find((horse) => horse.communityHorseId === entry.communityHorseId)?.id ?? "";
  if (entry.racingHorseId) return horses.find((horse) => horse.racingHorseId === entry.racingHorseId)?.id ?? "";
  if (entry.formfavCode && entry.horseName) {
    const name = entry.horseName.toLowerCase();
    return horses.find((horse) => horse.formfavCode === entry.formfavCode && horse.formfavName.toLowerCase() === name)?.id ?? "";
  }
  const name = entry.horseName.toLowerCase();
  if (!name) return "";
  return horses.find((horse) => horse.name.toLowerCase() === name)?.id ?? "";
}

export function virtualAddBody(entry: ClaimEntry): Record<string, unknown> | null {
  const notes = "Added from Claim Game";
  if (entry.communityHorseId) return { source: "community", communityHorseId: entry.communityHorseId, notes };
  if (entry.racingHorseId) return { source: "racing", racingHorseId: entry.racingHorseId, notes };
  if (entry.horseName && entry.formfavCode) {
    return {
      source: "formfav",
      formfavName: entry.horseName,
      formfavCode: entry.formfavCode,
      ...(entry.formfavRunnerId ? { formfavRunnerId: entry.formfavRunnerId } : {}),
      notes,
    };
  }
  if (!entry.horseName) return null;
  return {
    source: "manual",
    name: entry.horseName,
    ...(entry.sire ? { sire: entry.sire } : {}),
    ...(entry.dam ? { dam: entry.dam } : {}),
    ...(entry.sex ? { sex: entry.sex } : {}),
    notes,
  };
}

export function virtualStateQuery(entry: ClaimEntry): string {
  if (entry.communityHorseId) return `communityHorseId=${encodeURIComponent(entry.communityHorseId)}`;
  if (entry.racingHorseId) return `racingHorseId=${encodeURIComponent(entry.racingHorseId)}`;
  if (entry.formfavCode && entry.horseName) {
    return `formfavName=${encodeURIComponent(entry.horseName)}&formfavCode=${encodeURIComponent(entry.formfavCode)}`;
  }
  return "";
}

export function virtualHorseId(value: unknown): string {
  const obj = record(value);
  const horse = record(obj?.horse) ?? obj;
  return horse ? pick(horse, ["id"]) : "";
}

export function watchCreateBody(entry: ClaimEntry, patch: Record<string, unknown>): Record<string, unknown> {
  const body: Record<string, unknown> = {
    entryId: entry.id,
    horseName: entry.horseName,
    track: entry.track,
    raceNumber: entry.raceNumber,
    raceDate: entry.raceDate,
    postTime: entry.postTime,
    postTimeLocal: entry.postTimeLocal,
    postTimeZone: entry.postTimeZone,
    claimingPrice: entry.claimingPrice,
    claimingLabel: entry.claimingLabel,
    isOptionalClaiming: entry.isOptionalClaiming,
    reEntered: entry.reEntered,
    sire: entry.sire,
    dam: entry.dam,
    damSire: entry.damSire,
    pedigree: entry.pedigree,
    sex: entry.sex,
    communityHorseId: entry.communityHorseId,
    racingHorseId: entry.racingHorseId,
    formfavCode: entry.formfavCode,
    formfavRunnerId: entry.formfavRunnerId,
    ...patch,
  };
  return Object.fromEntries(Object.entries(body).filter(([, item]) => item !== "" && item != null));
}

function coverageParts(obj: Record<string, unknown>) {
  const nested = record(obj.coverage) ?? record(obj.scanCoverage) ?? record(obj.scan);
  const note = typeof obj.coverage === "string" ? str(obj.coverage) : nested ? pick(nested, ["note", "summary", "label"]) : "";
  return {
    races: num(obj.racesScanned ?? obj.races_scanned ?? nested?.races ?? nested?.racesScanned ?? nested?.races_scanned),
    horses: num(obj.horsesScanned ?? obj.horses_scanned ?? nested?.horses ?? nested?.horsesScanned ?? nested?.horses_scanned),
    note: note || pick(obj, ["coverageNote", "coverage_note"]),
  };
}

function reportStamp(date: string, publishedAt: string): number {
  const raw = publishedAt || date;
  if (!raw) return 0;
  const time = Date.parse(raw.includes("T") ? raw : `${raw}T12:00:00Z`);
  return Number.isFinite(time) ? time : 0;
}

function parseReport(value: unknown): ClaimReport | null {
  const obj = record(value);
  if (!obj) return null;
  const date = pick(obj, ["date", "reportDate", "report_date"]);
  const publishedAt = pick(obj, ["publishedAt", "published_at"]);
  const id = pick(obj, ["id", "reportId", "report_id"]) || date || publishedAt;
  const label = pick(obj, ["label", "title"]) || fmtDayOrDate(date) || publishedLabel(publishedAt);
  if (!id || !label) return null;
  const coverage = coverageParts(obj);
  return {
    id,
    label,
    date,
    publishedAt,
    racesScanned: coverage.races,
    horsesScanned: coverage.horses,
    claimersScouted: num(obj.claimersScouted ?? obj.claimers_scouted),
    shortlisted: num(obj.shortlisted),
    watching: num(obj.watching),
    coverage: coverage.note,
    board: Array.isArray(obj.tiers) ? parseBoard(obj) : null,
  };
}

export function parseReports(value: unknown): ClaimReport[] | null {
  const obj = record(value);
  const list = Array.isArray(value) ? value : obj ? obj.reports ?? obj.items : null;
  if (!Array.isArray(list)) return null;
  return list
    .map(parseReport)
    .filter((item): item is ClaimReport => item !== null)
    .sort((a, b) => reportStamp(b.date, b.publishedAt) - reportStamp(a.date, a.publishedAt));
}

export function coverageLine(report: ClaimReport): string {
  const parts: string[] = [];
  if (report.racesScanned != null) parts.push(`${report.racesScanned} races scanned`);
  if (report.horsesScanned != null) parts.push(`${report.horsesScanned} horses scanned`);
  if (report.coverage) parts.push(report.coverage);
  return parts.join(" · ");
}

export function latestReportAt(reports: ClaimReport[], entries: ClaimEntry[]): string {
  const stamps = [
    ...reports.map((report) => ({ at: report.publishedAt || report.date, time: reportStamp(report.date, report.publishedAt) })),
    ...entries.map((entry) => {
      const at = entry.scoutBrief?.publishedAt ?? "";
      const time = Date.parse(at);
      return { at, time: Number.isFinite(time) ? time : 0 };
    }),
  ].filter((item) => item.at && item.time > 0);
  stamps.sort((a, b) => b.time - a.time);
  return stamps[0]?.at ?? "";
}

export function dashboardKpis(report: ClaimReport | null, entries: ClaimEntry[], tracked: number, latestAt: string): DashboardKpis {
  if (!report && entries.length === 0 && !latestAt) {
    return { claimersScouted: null, racesScanned: null, horsesScanned: null, shortlisted: null, watching: null, tracked: null, latestAt: "" };
  }
  return {
    claimersScouted: report?.claimersScouted ?? entries.length,
    racesScanned: report?.racesScanned ?? null,
    horsesScanned: report?.horsesScanned ?? null,
    shortlisted: report?.shortlisted ?? entries.filter((entry) => entry.status === "shortlisted").length,
    watching: report?.watching ?? entries.filter((entry) => entry.status === "watching").length,
    tracked,
    latestAt,
  };
}

export function kpiText(value: number | null): string {
  return value == null ? "—" : String(value);
}
