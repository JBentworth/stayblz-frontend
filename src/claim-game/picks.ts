import { addZoneDays, fmtDay, zoneDateInput } from "../appTime";
import { parseStayblzScore, STAYBLZ_TIER_LABELS, tierFromStayblzScore } from "../stayblz/stayblzScore";
import { fixMoneyArticles, pooledEntries, type ClaimBoard, type ClaimEntry } from "./parse";
import { roundTagMultiple } from "./tagMultiple";

export type PickWindow = "today" | "tomorrow" | "week";

export type PickWindowSlice = {
  start: string;
  end: string;
  pickCount: number | null;
  poolSize: number | null;
  dates: string[];
};

export type PickWindows = {
  today: PickWindowSlice;
  tomorrow: PickWindowSlice;
  week: PickWindowSlice;
};

export type WeeklyPicks = {
  picks: ClaimEntry[];
  /** Rule-breaking closest matches. Empty when the API omits the field or no rules are active. */
  nearMisses: ClaimEntry[];
  weekStart: string;
  weekEnd: string;
  updatedAt: string;
  emptyReason: string;
  rulesSummary: string[];
  exactCount: number | null;
  closestCount: number | null;
  mostRestrictiveRule: string;
  mostRestrictiveLabel: string;
  hint: string;
  /** Unfiltered candidate pool when the API sends one for client backfill. */
  pool: ClaimEntry[];
  /** True when the picks payload includes day-window fields from BE #376. */
  windowsSupported: boolean;
  window: PickWindow | "";
  windowStart: string;
  windowEnd: string;
  windowDays: 7 | 14 | null;
  poolSize: number | null;
  windowPoolSize: number | null;
  evaluatedDates: string[];
  nextActiveRacingDate: string | null;
  todayPickCount: number | null;
  tomorrowPickCount: number | null;
  weekPickCount: number | null;
  windows: PickWindows | null;
};

export const PICK_WINDOWS: { id: PickWindow; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "tomorrow", label: "Tomorrow" },
  { id: "week", label: "This Week" },
];

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Top 20 from a published board: standouts first, then the highest stored value scores. */
export function rankBoardPicks(board: ClaimBoard, limit = 20): ClaimEntry[] {
  const listed = pooledEntries(board);
  const standouts = (board.standouts.length ? board.standouts : listed.filter((entry) => entry.standout))
    .slice()
    .sort((left, right) => (left.standoutRank ?? 999) - (right.standoutRank ?? 999) || (left.sortIndex ?? 999) - (right.sortIndex ?? 999));
  const seen = new Set<string>();
  const ranked: ClaimEntry[] = [];
  const push = (entry: ClaimEntry) => {
    if (seen.has(entry.id) || ranked.length >= limit) return;
    seen.add(entry.id);
    ranked.push(entry);
  };
  standouts.forEach(push);
  listed
    .slice()
    .sort((left, right) => (right.valueScore ?? -1) - (left.valueScore ?? -1) || (left.sortIndex ?? 999) - (right.sortIndex ?? 999))
    .forEach(push);
  return ranked;
}

function textList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => text(item)).filter(Boolean);
}

function countOf(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function readPickWindow(value: unknown): PickWindow | "" {
  const token = text(value).toLowerCase().replace(/_/g, "-");
  if (token === "today") return "today";
  if (token === "tomorrow") return "tomorrow";
  if (token === "week" || token === "this-week") return "week";
  return "";
}

function parseWindowSlice(value: unknown): PickWindowSlice {
  const obj = record(value);
  return {
    start: obj ? text(obj.start) : "",
    end: obj ? text(obj.end) : "",
    pickCount: obj ? countOf(obj.pickCount ?? obj.pick_count) : null,
    poolSize: obj ? countOf(obj.poolSize ?? obj.pool_size) : null,
    dates: obj ? textList(obj.dates) : [],
  };
}

function parseWindows(value: unknown): PickWindows | null {
  const obj = record(value);
  if (!obj) return null;
  if (!("today" in obj) && !("tomorrow" in obj) && !("week" in obj)) return null;
  return {
    today: parseWindowSlice(obj.today),
    tomorrow: parseWindowSlice(obj.tomorrow),
    week: parseWindowSlice(obj.week),
  };
}

function windowDaysOf(value: unknown): 7 | 14 | null {
  const n = countOf(value);
  if (n === 7 || n === 14) return n;
  return null;
}

export function emptyWeekly(partial: Partial<WeeklyPicks> = {}): WeeklyPicks {
  return {
    picks: [],
    nearMisses: [],
    weekStart: "",
    weekEnd: "",
    updatedAt: "",
    emptyReason: "",
    rulesSummary: [],
    exactCount: null,
    closestCount: null,
    mostRestrictiveRule: "",
    mostRestrictiveLabel: "",
    hint: "",
    pool: [],
    windowsSupported: false,
    window: "",
    windowStart: "",
    windowEnd: "",
    windowDays: null,
    poolSize: null,
    windowPoolSize: null,
    evaluatedDates: [],
    nextActiveRacingDate: null,
    todayPickCount: null,
    tomorrowPickCount: null,
    weekPickCount: null,
    windows: null,
    ...partial,
  };
}

export function windowTabLabel(id: PickWindow, picks: WeeklyPicks | null): string {
  const name = PICK_WINDOWS.find((row) => row.id === id)?.label ?? id;
  const count = id === "today"
    ? picks?.todayPickCount ?? picks?.windows?.today.pickCount ?? null
    : id === "tomorrow"
      ? picks?.tomorrowPickCount ?? picks?.windows?.tomorrow.pickCount ?? null
      : picks?.weekPickCount ?? picks?.windows?.week.pickCount ?? null;
  return count == null ? name : `${name} (${count})`;
}

/** Day tab label with an explicit count (the count reconciled with the picks on screen). */
export function dayTabLabel(id: PickWindow, count: number | null, picks: WeeklyPicks | null): string {
  const name = PICK_WINDOWS.find((row) => row.id === id)?.label ?? id;
  if (!picks || count == null) return windowTabLabel(id, picks);
  return `${name} (${count})`;
}

export function emptyTodayCopy(nextActiveRacingDate: string | null): string {
  const day = nextActiveRacingDate ? shortDay(nextActiveRacingDate) : "";
  if (day) return `No claiming picks running today — next active racing day is ${day}`;
  return "No claiming picks running today";
}

function scoreOutOf100(entry: ClaimEntry): number | null {
  if (entry.stayblzScore != null) return entry.stayblzScore;
  if (entry.overallScore != null) return entry.overallScore;
  if (entry.relativeValueScore != null && entry.relativeValueScore >= 0 && entry.relativeValueScore <= 100) {
    return entry.relativeValueScore;
  }
  return null;
}

export function valueMeterFor(entry: ClaimEntry): {
  tier: 1 | 2 | 3 | 4 | 5;
  label: string;
  phrase: string;
  score: number | null;
  line: string;
} | null {
  const score = scoreOutOf100(entry);
  const tier = entry.valueTier ?? tierFromStayblzScore(score);
  if (!tier && score == null) return null;
  const resolvedTier = tier ?? 1;
  const label = entry.valueTierLabel || STAYBLZ_TIER_LABELS[resolvedTier];
  const phrase = /^top\s+\d+/i.test(entry.valueTierPhrase)
    ? entry.valueTierPhrase
    : entry.topPercent != null && entry.topPercent > 0
      ? `Top ${Number.isInteger(entry.topPercent) ? entry.topPercent : entry.topPercent.toFixed(1).replace(/\.0$/, "")}% of this week's pool`
      : "";
  const line = score != null ? `${Math.round(score)} / 100` : [label, phrase].filter(Boolean).join(" · ");
  return { tier: resolvedTier, label, phrase, score, line };
}

export function stayblzScoreViewFor(entry: ClaimEntry, factors = entry.valueFactors) {
  if (entry.stayblzScore == null && entry.overallScore == null && entry.relativeValueScore == null && entry.valueTier == null) {
    return null;
  }
  return parseStayblzScore(
    {
      stayblzScore: entry.stayblzScore,
      overallScore: entry.overallScore,
      relativeValueScore: entry.relativeValueScore,
      valueTier: entry.valueTier,
      valueTierLabel: entry.valueTierLabel,
      valueTierPhrase: entry.valueTierPhrase,
      topPercent: entry.topPercent,
      dataConfidence: entry.dataConfidence,
      factorsOnFile: entry.factorsOnFile,
      factorsTotal: entry.factorsTotal,
      sexTrackLabel: entry.sexTrackLabel,
      claimingTagBasis: entry.claimingTagBasis,
      claimingPrice: entry.claimingPrice,
      sex: entry.sexLabel || entry.sex,
      scoreBreakdown: factors.length
        ? {
            factors,
            factorsAvailableCount: entry.factorsOnFile,
            factorsTotalCount: entry.factorsTotal ?? (entry.scoreMode === "seven" ? 7 : factors.length),
          }
        : undefined,
    },
    { sex: entry.sexLabel || entry.sex, claimingPrice: entry.claimingPrice, topPercent: entry.topPercent, valueTierPhrase: entry.valueTierPhrase },
  );
}

export function parseWeeklyPicks(value: unknown, parseEntry: (row: unknown) => ClaimEntry | null): WeeklyPicks | null {
  const obj = record(value);
  const list = Array.isArray(value)
    ? value
    : obj
      ? obj.picks ?? obj.entries ?? obj.horses ?? obj.items
      : null;
  if (!Array.isArray(list)) return null;
  const picks = list.map(parseEntry).filter((entry): entry is ClaimEntry => entry !== null).slice(0, 20);
  const nearRaw = obj ? obj.nearMisses ?? obj.near_misses : null;
  const nearMisses = Array.isArray(nearRaw)
    ? nearRaw.map(parseEntry).filter((entry): entry is ClaimEntry => entry !== null).slice(0, 20)
    : [];
  const poolRaw = obj ? obj.pool ?? obj.candidates ?? obj.boardPicks ?? obj.board_picks : null;
  const pool = Array.isArray(poolRaw)
    ? poolRaw.map(parseEntry).filter((entry): entry is ClaimEntry => entry !== null)
    : [];
  const rules = obj ? record(obj.rules) ?? record(obj.rulesMeta) ?? record(obj.rules_meta) ?? record(obj.rulesSummary) ?? record(obj.rules_summary) ?? obj : null;
  const windows = obj ? parseWindows(obj.windows) : null;
  const window = obj ? readPickWindow(obj.window) : "";
  const todayPickCount = obj ? countOf(obj.todayPickCount ?? obj.today_pick_count) ?? windows?.today.pickCount ?? null : null;
  const tomorrowPickCount = obj ? countOf(obj.tomorrowPickCount ?? obj.tomorrow_pick_count) ?? windows?.tomorrow.pickCount ?? null : null;
  const weekPickCount = obj ? countOf(obj.weekPickCount ?? obj.week_pick_count) ?? windows?.week.pickCount ?? null : null;
  const windowsSupported = Boolean(
    window
    || windows
    || todayPickCount != null
    || tomorrowPickCount != null
    || weekPickCount != null
    || (obj && (obj.windowStart || obj.window_start || obj.nextActiveRacingDate || obj.next_active_racing_date)),
  );
  return {
    picks,
    nearMisses,
    weekStart: obj ? text(obj.weekStart ?? obj.week_start ?? obj.from) : "",
    weekEnd: obj ? text(obj.weekEnd ?? obj.week_end ?? obj.to) : "",
    updatedAt: obj ? text(obj.updatedAt ?? obj.updated_at ?? obj.generatedAt ?? obj.generated_at ?? obj.publishedAt ?? obj.published_at) : "",
    emptyReason: obj ? text(obj.emptyReason ?? obj.empty_reason) : "",
    rulesSummary: textList(obj?.rulesSummary ?? obj?.rules_summary ?? rules?.rulesSummary ?? rules?.summary),
    exactCount: (() => {
      const n = obj?.exactMatchCount ?? obj?.exact_match_count ?? obj?.exactCount ?? obj?.exact_count ?? rules?.exactMatchCount ?? rules?.exact_match_count ?? rules?.exactCount ?? rules?.exact_count;
      return typeof n === "number" && Number.isFinite(n) ? n : null;
    })(),
    closestCount: (() => {
      const n = obj?.closestCount ?? obj?.closest_count ?? obj?.nearMissCount ?? rules?.closestMatchCount ?? rules?.closestCount ?? rules?.closest_count;
      return typeof n === "number" && Number.isFinite(n) ? n : null;
    })(),
    mostRestrictiveRule: (() => {
      const raw = obj?.mostRestrictiveRule ?? obj?.most_restrictive_rule ?? rules?.mostRestrictiveRule ?? rules?.most_restrictive_rule;
      const nested = record(raw);
      return nested ? text(nested.key ?? nested.id ?? nested.rule) : text(raw);
    })(),
    mostRestrictiveLabel: (() => {
      const direct = obj ? text(obj.mostRestrictiveLabel ?? obj.most_restrictive_label ?? rules?.mostRestrictiveLabel ?? rules?.most_restrictive_label) : "";
      if (direct) return direct;
      const nested = record(obj?.mostRestrictiveRule ?? obj?.most_restrictive_rule ?? rules?.mostRestrictiveRule ?? rules?.most_restrictive_rule);
      return nested ? text(nested.label) : "";
    })(),
    hint: (() => {
      const direct = obj ? text(obj.hint ?? obj.adjustmentHint ?? obj.adjustment_hint ?? rules?.hint) : "";
      if (direct) return direct;
      const nested = record(obj?.mostRestrictiveRule ?? obj?.most_restrictive_rule ?? rules?.mostRestrictiveRule ?? rules?.most_restrictive_rule);
      return nested ? text(nested.suggestion) : "";
    })(),
    pool,
    windowsSupported,
    window,
    windowStart: obj ? text(obj.windowStart ?? obj.window_start) : "",
    windowEnd: obj ? text(obj.windowEnd ?? obj.window_end) : "",
    windowDays: obj ? windowDaysOf(obj.windowDays ?? obj.window_days) : null,
    poolSize: obj ? countOf(obj.poolSize ?? obj.pool_size) : null,
    windowPoolSize: obj ? countOf(obj.windowPoolSize ?? obj.window_pool_size) : null,
    evaluatedDates: obj ? textList(obj.evaluatedDates ?? obj.evaluated_dates) : [],
    nextActiveRacingDate: obj ? text(obj.nextActiveRacingDate ?? obj.next_active_racing_date) || null : null,
    todayPickCount,
    tomorrowPickCount,
    weekPickCount,
    windows,
  };
}

function shortDay(day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!match) return "";
  return fmtDay(`${match[1]}-${match[2]}-${match[3]}`, { month: "short", day: "numeric" });
}

/** Selected window dates when the API sent them, else the evaluated week. */
export function windowLabel(picks: WeeklyPicks | null): string {
  const start = picks?.windowStart ? shortDay(picks.windowStart) : "";
  const end = picks?.windowEnd ? shortDay(picks.windowEnd) : "";
  if (start && end) return start === end ? start : `${start} – ${end}`;
  return weekLabel(picks);
}

/** Empty today that fell back to the week board. */
export function emptyTodayFallbackCopy(picks: WeeklyPicks | null): string {
  const range = weekLabel(picks);
  return range ? `No races today — showing this week's picks · ${range}` : "No races today — showing this week's picks";
}

export function shouldFallbackTodayToWeek(window: PickWindow, picks: WeeklyPicks | null): boolean {
  if (window !== "today" || !picks) return false;
  const todayCount = picks.todayPickCount ?? picks.windows?.today.pickCount ?? (picks.window === "today" ? picks.picks.length : null);
  const weekCount = picks.weekPickCount ?? picks.windows?.week.pickCount ?? 0;
  return todayCount === 0 && (weekCount > 0 || picks.picks.length > 0);
}

/**
 * Keep only pool rows whose race date falls inside the response's selected day window.
 * Used for the client board fallback so a day tab never shows horses from other days.
 * Rows without a race date, or payloads without window bounds, are kept as-is.
 */
export function poolInPickWindow(pool: ClaimEntry[], picks: Pick<WeeklyPicks, "window" | "windowStart" | "windowEnd" | "windows">): ClaimEntry[] {
  const slice = picks.window && picks.windows ? picks.windows[picks.window] : null;
  const start = (picks.windowStart || slice?.start || "").slice(0, 10);
  const end = (picks.windowEnd || slice?.end || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return pool;
  return pool.filter((entry) => {
    const day = /^(\d{4}-\d{2}-\d{2})/.exec(entry.raceDate ?? "")?.[1] ?? "";
    return !day || (day >= start && day <= end);
  });
}

/** Pick the first non-empty day window when initial load lands on a 0-pick window. */
export function firstNonEmptyPickWindow(current: PickWindow, picks: WeeklyPicks | null): PickWindow | null {
  if (!picks?.windowsSupported) return null;
  const counts: Record<PickWindow, number | null> = {
    today: picks.todayPickCount ?? picks.windows?.today.pickCount ?? (picks.window === "today" ? picks.picks.length : null),
    tomorrow: picks.tomorrowPickCount ?? picks.windows?.tomorrow.pickCount ?? (picks.window === "tomorrow" ? picks.picks.length : null),
    week: picks.weekPickCount ?? picks.windows?.week.pickCount ?? (picks.window === "week" ? picks.picks.length : null),
  };
  if ((counts[current] ?? 0) > 0) return null;
  const order: PickWindow[] = ["today", "tomorrow", "week"];
  for (const candidate of order) {
    if (candidate !== current && (counts[candidate] ?? 0) > 0) return candidate;
  }
  return null;
}

/** Week label from the API, else the race dates on the picks, else the next seven Utah days. */
export function weekLabel(picks: WeeklyPicks | null): string {
  const start = picks?.weekStart ? shortDay(picks.weekStart) : "";
  const end = picks?.weekEnd ? shortDay(picks.weekEnd) : "";
  if (start && end) return `${start} – ${end}`;
  const dates = (picks?.picks ?? [])
    .map((entry) => /^(\d{4}-\d{2}-\d{2})/.exec(entry.raceDate)?.[1] ?? "")
    .filter(Boolean)
    .sort();
  if (dates.length) {
    const first = shortDay(dates[0]);
    const last = shortDay(dates[dates.length - 1]);
    return first && last && first !== last ? `${first} – ${last}` : first;
  }
  const today = zoneDateInput();
  const later = zoneDateInput(addZoneDays(Date.now(), 6));
  const from = shortDay(today);
  const to = shortDay(later);
  return from && to ? `${from} – ${to}` : "";
}

function labeled(label: string, text: string): string {
  const value = text.trim();
  if (!value) return "";
  return value.toLowerCase().startsWith(label.toLowerCase()) ? value : `${label}: ${value}`;
}

function damRecord(entry: ClaimEntry): string {
  return labeled("Dam's record", entry.firstDamText || entry.damBlackTypeText);
}

function ownRecord(entry: ClaimEntry): string {
  return labeled("Own black type", entry.ownBlackTypeText);
}

export function whyPillsFor(entry: ClaimEntry): string[] {
  const source = entry.whyPills.length
    ? entry.whyPills
    : [
        entry.earningsRatio != null ? `Earned ${entry.earningsRatio}× tag` : "",
        entry.damBlackType ? "Dam black type" : "",
        entry.ownBlackType ? "Own black type" : "",
        entry.salePriceUsd != null && entry.salePriceUsd > 0 ? `Sold ${entry.salePriceUsd.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })}` : "",
        entry.breeding === "breeding" ? "Breeding upside" : "",
      ];
  return source
    .map((pill) => (/^black-type dam$/i.test(pill.trim()) ? "Dam black type" : pill.trim()))
    .filter((pill) => pill && !/^sold \$0(?:\.0+)?$/i.test(pill) && !/past auction sale was \$0\b/i.test(pill))
    .map((pill) => fixMoneyArticles(pill))
    .slice(0, 4);
}

function hideZeroSaleCopy(textValue: string): string {
  return textValue
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter((part) => part && !(/\$0(?:\.0+)?\b/.test(part) && /sale|sold|auction/i.test(part)))
    .join(" ");
}

/** Periods after these tokens are initials or titles, not sentence ends. */
const SENTENCE_ABBREVIATION = /(?:^|[^A-Za-z])(?:[A-Za-z]|St|Mt|Mr|Mrs|Dr|Jr|Sr)$/i;

/** Capitalize the first letter of each sentence in why-claim prose. */
export function sentenceCaseProse(textValue: string): string {
  const cleaned = hideZeroSaleCopy(textValue);
  if (!cleaned) return "";
  const cased = cleaned.replace(/(^|[.!?]\s+)([a-z])/g, (match, lead: string, letter: string, offset: number) => {
    if (lead.startsWith(".") && SENTENCE_ABBREVIATION.test(cleaned.slice(0, offset))) return match;
    return `${lead}${letter.toUpperCase()}`;
  });
  return fixMoneyArticles(cased);
}

/**
 * Reconcile stale claiming-tag multiples embedded in carried/archived summary_notes or why_value
 * prose (e.g. "Auction sale $47,000 (9.4x $5,000 tag)") against the card's current claimingPrice.
 */
export function reconcileTagMultiples(textValue: string, currentTag: number | null | undefined): string {
  if (!textValue || currentTag == null || !Number.isFinite(currentTag) || currentTag <= 0) return textValue;
  const tagFormatted = Math.round(currentTag).toLocaleString("en-US");
  return textValue.replace(
    /(\$(\d[\d,]*(?:\.\d+)?)\s*\(\s*)[\d]+(?:\.[\d]+)?\s*[x×]\s*\$(\d[\d,]*(?:\.\d+)?)\s*tag(\s*\))/gi,
    (match, prefix: string, amountRaw: string, oldTagRaw: string, suffix: string) => {
      const amount = Number(amountRaw.replace(/,/g, ""));
      const oldTag = Number(oldTagRaw.replace(/,/g, ""));
      if (!Number.isFinite(amount) || !Number.isFinite(oldTag) || oldTag <= 0) return match;
      // Recompute from the dollar amount whenever the prose names an older tag, and also when the
      // same tag's multiple was rounded differently (toFixed half cases such as 11.35 -> 11.3).
      const multiple = roundTagMultiple(amount / currentTag);
      const shown = /\(\s*([\d]+(?:\.[\d]+)?)\s*[x×]/i.exec(match)?.[1] ?? "";
      if (Math.round(oldTag) === Math.round(currentTag) && Number(shown) === multiple) return match;
      return `${prefix}${multiple}x $${tagFormatted} tag${suffix}`;
    },
  );
}

export function scoutProse(entry: ClaimEntry): string[] {
  const brief = entry.scoutBrief;
  const dam = damRecord(entry);
  const own = ownRecord(entry);
  const parts = [
    brief?.summaryNotes ?? "",
    entry.whySummary || entry.whyValue,
    own,
    dam,
    entry.salesHistoryText || entry.saleNote,
    entry.recordLine,
    brief?.blackTypeNotes ?? "",
    brief?.sireBookNotes ?? "",
    brief?.crossNotes ?? "",
    brief?.reEnteredNote ?? "",
  ];
  const seen = new Set<string>();
  return parts.flatMap((part) => {
    const textValue = sentenceCaseProse(reconcileTagMultiples(part, entry.claimingPrice));
    if (!textValue || seen.has(textValue)) return [];
    if (/\$0(?:\.0+)?\b/.test(textValue) && /sale|sold|auction/i.test(textValue)) return [];
    if (dam && textValue === sentenceCaseProse(entry.firstDamText || entry.damBlackTypeText)) return [];
    if (own && textValue === sentenceCaseProse(entry.ownBlackTypeText)) return [];
    seen.add(textValue);
    return [textValue];
  });
}
