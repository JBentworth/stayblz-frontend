import { addZoneDays, fmtDay, zoneDateInput } from "../appTime";
import { pooledEntries, type ClaimBoard, type ClaimEntry } from "./parse";

export type WeeklyPicks = {
  picks: ClaimEntry[];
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
};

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

export function parseWeeklyPicks(value: unknown, parseEntry: (row: unknown) => ClaimEntry | null): WeeklyPicks | null {
  const obj = record(value);
  const list = Array.isArray(value)
    ? value
    : obj
      ? obj.picks ?? obj.entries ?? obj.horses ?? obj.items
      : null;
  if (!Array.isArray(list)) return null;
  const picks = list.map(parseEntry).filter((entry): entry is ClaimEntry => entry !== null).slice(0, 20);
  const poolRaw = obj ? obj.pool ?? obj.candidates ?? obj.boardPicks ?? obj.board_picks : null;
  const pool = Array.isArray(poolRaw)
    ? poolRaw.map(parseEntry).filter((entry): entry is ClaimEntry => entry !== null)
    : [];
  const rules = obj ? record(obj.rules) ?? record(obj.rulesMeta) ?? record(obj.rules_meta) ?? obj : null;
  return {
    picks,
    weekStart: obj ? text(obj.weekStart ?? obj.week_start ?? obj.from) : "",
    weekEnd: obj ? text(obj.weekEnd ?? obj.week_end ?? obj.to) : "",
    updatedAt: obj ? text(obj.updatedAt ?? obj.updated_at ?? obj.publishedAt ?? obj.published_at) : "",
    emptyReason: obj ? text(obj.emptyReason ?? obj.empty_reason) : "",
    rulesSummary: textList(obj?.rulesSummary ?? obj?.rules_summary ?? rules?.rulesSummary ?? rules?.summary),
    exactCount: (() => {
      const n = obj?.exactCount ?? obj?.exact_count ?? rules?.exactCount ?? rules?.exact_count;
      return typeof n === "number" && Number.isFinite(n) ? n : null;
    })(),
    closestCount: (() => {
      const n = obj?.closestCount ?? obj?.closest_count ?? rules?.closestCount ?? rules?.closest_count;
      return typeof n === "number" && Number.isFinite(n) ? n : null;
    })(),
    mostRestrictiveRule: obj ? text(obj.mostRestrictiveRule ?? obj.most_restrictive_rule ?? rules?.mostRestrictiveRule) : "",
    mostRestrictiveLabel: obj ? text(obj.mostRestrictiveLabel ?? obj.most_restrictive_label ?? rules?.mostRestrictiveLabel) : "",
    hint: obj ? text(obj.hint ?? obj.adjustmentHint ?? obj.adjustment_hint ?? rules?.hint) : "",
    pool,
  };
}

function shortDay(day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!match) return "";
  return fmtDay(`${match[1]}-${match[2]}-${match[3]}`, { month: "short", day: "numeric" });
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
    .slice(0, 4);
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
    const textValue = part.trim();
    if (!textValue || seen.has(textValue)) return [];
    if (dam && textValue === (entry.firstDamText || entry.damBlackTypeText).trim()) return [];
    if (own && textValue === entry.ownBlackTypeText.trim()) return [];
    seen.add(textValue);
    return [textValue];
  });
}
