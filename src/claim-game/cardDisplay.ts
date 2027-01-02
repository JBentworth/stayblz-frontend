import type { ClaimEntry, FactorTone, ValueFactor } from "./parse";
import { MISSING_FACTOR } from "../stayblz/stayblzScore";
import { formatSaleHistoryText, hasSaleHistory, saleHistoryLines } from "./saleHistory";
import { claimPercentFromRange } from "./rankDisplay";
import { firstDamLabel } from "../lib/claimGameGrades";

export type BlackTypeFlag = boolean | null;

export type BlackTypeRow = {
  id: string;
  label: string;
  value: BlackTypeFlag;
};

/** True when a fetch was cancelled on purpose and must not update the UI. */
export function isAbortError(reason: unknown, signal?: AbortSignal | null): boolean {
  if (signal?.aborted) return true;
  if (!reason || typeof reason !== "object") return false;
  const name = "name" in reason ? String((reason as { name?: unknown }).name ?? "") : "";
  return name === "AbortError";
}

/** Abort when any of the given signals abort. */
export function mergeAbortSignals(...signals: Array<AbortSignal | null | undefined>): AbortSignal {
  const controller = new AbortController();
  const abort = () => controller.abort();
  for (const signal of signals) {
    if (!signal) continue;
    if (signal.aborted) {
      controller.abort();
      return controller.signal;
    }
    signal.addEventListener("abort", abort, { once: true });
  }
  return controller.signal;
}

function cleanLabel(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function slashParts(value: string): string[] {
  return cleanLabel(value)
    .split(/\s*(?:\/|\|)\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Drop repeated race-type or class pieces, including `CLAIMING / CLAIMING`. */
export function dedupeRaceLabel(value: string): string {
  const seen = new Set<string>();
  const parts: string[] = [];
  slashParts(value).forEach((part) => {
    const key = part.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    parts.push(part);
  });
  return parts.join(" / ");
}

/**
 * Keep each race-type / conditions line once. When one line already contains
 * the other, keep the longer Meadowlands-style wording.
 */
export function uniqueRaceLabels(...values: string[]): string[] {
  const kept: string[] = [];
  values.forEach((raw) => {
    const next = dedupeRaceLabel(raw);
    if (!next) return;
    const key = next.toLowerCase();
    const index = kept.findIndex((item) => {
      const current = item.toLowerCase();
      return current === key || current.includes(key) || key.includes(current);
    });
    if (index < 0) {
      kept.push(next);
      return;
    }
    if (next.length > kept[index].length) kept[index] = next;
  });
  return kept;
}

export function flagWord(value: BlackTypeFlag | undefined): string {
  if (value === true) return "Yes";
  if (value === false) return "No";
  return "—";
}

export function blackTypeRows(entry: ClaimEntry): BlackTypeRow[] {
  return [
    { id: "own", label: "Own black type", value: entry.ownBlackType },
    { id: "dam", label: "Dam black type", value: entry.damBlackType },
    { id: "own-winner", label: "Horse stakes winner", value: entry.ownStakesWinner },
    { id: "own-placed", label: "Horse stakes placed", value: entry.ownStakesPlaced },
    { id: "dam-winner", label: "Dam stakes winner", value: entry.damStakesWinner },
    { id: "dam-placed", label: "Dam stakes placed", value: entry.damStakesPlaced },
  ];
}

export function hasBlackTypeCopy(entry: ClaimEntry): boolean {
  return Boolean(
    entry.ownBlackType ||
      entry.damBlackType ||
      entry.ownStakesWinner ||
      entry.ownStakesPlaced ||
      entry.damStakesWinner ||
      entry.damStakesPlaced ||
      entry.ownBlackTypeText.trim() ||
      entry.damBlackTypeText.trim() ||
      entry.firstDamText.trim() ||
      entry.highestStakesGrade.trim() ||
      (entry.stakesWins != null && entry.stakesWins > 0) ||
      (entry.stakesPlaced != null && entry.stakesPlaced > 0),
  );
}

export const STAKES_GRADE_STEPS = ["G1", "G2", "G3", "Listed", "Black-Type"] as const;
export type StakesGradeStep = (typeof STAKES_GRADE_STEPS)[number];

export const VALUE_FACTORS: { id: string; label: string }[] = [
  { id: "stallionFee", label: "Stallion Fee" },
  { id: "raceRecord", label: "Race Record" },
  { id: "salesHistory", label: "Sales History" },
  { id: "siblings", label: "Siblings" },
  { id: "stakesWins", label: "Stakes Wins" },
  { id: "stakesPlaced", label: "Stakes Placed" },
  { id: "winRatio", label: "Win Ratio" },
  { id: "earningsPerStart", label: "Earnings / Start" },
];

function compactMoney(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1000) {
    const thousands = amount / 1000;
    const digits = Number.isInteger(thousands) ? 0 : 1;
    return `$${thousands.toLocaleString("en-US", { maximumFractionDigits: digits })}K`;
  }
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export function studFeeLine(entry: ClaimEntry): string {
  const amount = entry.sireStudFeeLabel.trim()
    || (entry.sireStudFeeCents != null ? (entry.sireStudFeeCents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }) : "");
  if (!amount) return "";
  const year = entry.sireStudFeeYear != null ? `${entry.sireStudFeeYear} Stud Fee` : "Stud Fee";
  const farm = entry.sireFarmName.trim();
  return farm ? `${year}: ${amount} · ${farm}` : `${year}: ${amount}`;
}

function gradeFromText(textValue: string): StakesGradeStep | "" {
  const line = textValue.toLowerCase();
  if (!line) return "";
  if (/\b(?:g(?:rade)?\s*(?:1|i)\b|grade i\b)/.test(line) && !/\b(?:g(?:rade)?\s*(?:10|11|12))\b/.test(line)) return "G1";
  if (/\b(?:g(?:rade)?\s*(?:2|ii)\b)/.test(line)) return "G2";
  if (/\b(?:g(?:rade)?\s*(?:3|iii)\b)/.test(line)) return "G3";
  if (/\blisted\b/.test(line)) return "Listed";
  return "";
}

export function normalizeStakesGrade(value: string): StakesGradeStep | "" {
  const token = value.trim().toLowerCase().replace(/[_-]+/g, " ");
  if (!token) return "";
  if (token === "g1" || token === "grade 1" || token === "grade i" || token === "1") return "G1";
  if (token === "g2" || token === "grade 2" || token === "grade ii" || token === "2") return "G2";
  if (token === "g3" || token === "grade 3" || token === "grade iii" || token === "3") return "G3";
  if (token === "listed" || token === "l" || token === "lr") return "Listed";
  if (token === "black type" || token === "blacktype" || token === "bt") return "Black-Type";
  return gradeFromText(value);
}

export function stakesGradeFor(entry: ClaimEntry): {
  highest: StakesGradeStep | "";
  counts: string;
  note: string;
} | null {
  if (!hasBlackTypeCopy(entry) && !entry.highestStakesGrade) return null;
  const fromField = normalizeStakesGrade(entry.highestStakesGrade);
  const fromText = gradeFromText([entry.ownBlackTypeText, entry.stakesFinishNote].filter(Boolean).join(" "));
  const highest = fromField || fromText || (hasBlackTypeCopy(entry) ? "Black-Type" : "");
  if (!highest) return null;
  const winCount = entry.stakesWins;
  const placedCount = entry.stakesPlaced;
  const text = [entry.ownBlackTypeText, entry.stakesFinishNote].filter(Boolean).join(" ");
  const textPlaced = /\b(?:2nd|3rd|4th|second|third|placed)\b/i.test(text) && !/\b(?:1st|won|wins|winner)\b/i.test(text);
  const winner = !textPlaced && (entry.ownStakesWinner === true || (winCount != null && winCount > 0));
  const placed = textPlaced || (!winner && (entry.ownStakesPlaced === true || (placedCount != null && placedCount > 0)));
  const bits = [
    winCount != null ? `${winCount} win${winCount === 1 ? "" : "s"}` : winner ? "Stakes winner" : "",
    placedCount != null ? `${placedCount} placed` : placed ? "Stakes placed" : "",
  ].filter(Boolean);
  const gradeBit = highest === "Black-Type"
    ? (winner ? "Black-type winner" : placed ? "Black-type placed" : "Black-type")
    : `${highest} ${winner ? "Winner" : placed ? "Placed" : ""}`.trim();
  const countNote = placedCount != null && entry.ownStakesPlaced === true && winCount == null
    ? `${gradeBit} (${placedCount})`
    : winCount != null && entry.ownStakesWinner === true
      ? `${gradeBit} (${winCount})`
      : gradeBit;
  return {
    highest,
    counts: [countNote, ...bits.filter((bit) => !countNote.includes(bit))].filter(Boolean).join(" · "),
    note: entry.stakesFinishNote.trim(),
  };
}

function recordWinsStarts(recordLine: string): { wins: number; starts: number } | null {
  const match = /(\d+)\s*[-–]\s*(\d+)\s*[-–]\s*(\d+)(?:\s*[-–]\s*(\d+))?/.exec(recordLine)
    || /(\d+)\s*(?:for|\/)\s*(\d+)/i.exec(recordLine);
  if (!match) return null;
  if (match[4] != null || (match[3] != null && match[0].includes("-"))) {
    const starts = Number(match[1]);
    const wins = Number(match[2]);
    if (Number.isFinite(starts) && Number.isFinite(wins) && starts > 0) return { wins, starts };
  }
  const wins = Number(match[1]);
  const starts = Number(match[2]);
  if (Number.isFinite(wins) && Number.isFinite(starts) && starts > 0) return { wins, starts };
  return null;
}

function fallbackFactorValue(entry: ClaimEntry, id: string): string {
  if (id === "stallionFee") return studFeeLine(entry).replace(/^\d{4} Stud Fee: |^Stud Fee: /, "") || "";
  if (id === "raceRecord") return entry.recordLine.trim();
  if (id === "salesHistory") {
    const lines = saleHistoryLines(entry.saleComps, 2);
    if (lines.length) return lines.join(" · ");
    if (entry.salesHistoryText.trim()) return entry.salesHistoryText.trim();
    if (entry.salePriceUsd != null && entry.salePriceUsd > 0) return compactMoney(entry.salePriceUsd);
    return entry.saleNote.trim();
  }
  if (id === "siblings") return "";
  if (id === "stakesWins") {
    if (entry.stakesWins != null) return String(entry.stakesWins);
    if (entry.ownStakesWinner === true) return "Yes";
    if (entry.ownStakesWinner === false) return "No";
    return "";
  }
  if (id === "stakesPlaced") {
    if (entry.stakesPlaced != null) return String(entry.stakesPlaced);
    if (entry.ownStakesPlaced === true) return "Yes";
    if (entry.ownStakesPlaced === false) return "No";
    return "";
  }
  if (id === "winRatio") {
    const parsed = recordWinsStarts(entry.recordLine);
    if (!parsed) return "";
    const pct = (parsed.wins / parsed.starts) * 100;
    return `${pct.toFixed(1).replace(/\.0$/, "")}% (${parsed.wins}-for-${parsed.starts})`;
  }
  if (id === "earningsPerStart") {
    if (entry.earningsUsd == null || entry.careerStarts == null || entry.careerStarts <= 0) return "";
    return `${compactMoney(entry.earningsUsd / entry.careerStarts)} / start`;
  }
  return "";
}

export function factorRowsFor(entry: ClaimEntry): ValueFactor[] {
  if (entry.scoreMode === "seven" && entry.valueFactors.length) {
    return entry.valueFactors.map((row) => {
      const value = row.value.trim();
      const missing = !value || /^not on file/i.test(value) || row.tone === "unavailable";
      return {
        ...row,
        tone: missing ? "unavailable" : row.tone,
        value: missing ? MISSING_FACTOR : value,
        note: row.note?.trim() ?? "",
        points: missing ? null : row.points,
      };
    });
  }
  const sent = new Map(entry.valueFactors.map((factor) => [factor.id, factor]));
  return VALUE_FACTORS.map((def) => {
    const row = sent.get(def.id);
    const value = (row?.value || fallbackFactorValue(entry, def.id)).trim();
    const missing = !value || /^not on file/i.test(value);
    const tone: FactorTone = missing ? "unavailable" : row?.tone && row.tone !== "unavailable" ? row.tone : value ? (row?.tone ?? "unavailable") : "unavailable";
    return {
      id: def.id,
      label: def.label,
      tone: missing ? "unavailable" : tone,
      value: missing ? MISSING_FACTOR : value,
      note: row?.note?.trim() ?? "",
      points: missing ? null : row?.points ?? null,
      weight: row?.weight ?? null,
    };
  });
}

export function whatsGoodFor(entry: ClaimEntry, fallbackPills: string[]): string[] {
  if (entry.whatsGood.length) return entry.whatsGood;
  return fallbackPills;
}

const KNOWN_WATCH_OUT = /vet|layoff|scratch|eligible|checked|confirm|optional|claim|main track|not on file|neutral/i;

/** Drop truncated watch-out scraps such as `Mcl`, `Market St`, or `Iracebeth (`. */
export function isWatchOutFragment(line: string): boolean {
  const text = line.replace(/\s+/g, " ").trim();
  if (!text) return true;
  if (KNOWN_WATCH_OUT.test(text)) return false;
  if (/[([{]\s*$/.test(text) || /\([^)]*$/.test(text)) return true;
  if (text.length < 4) return true;
  if (/^\d+:?$/.test(text) || /^\d+(?:\s+\d+\/\d+)?\s*M$/i.test(text)) return true;
  if (/^[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?$/.test(text) && text.length <= 16) return true;
  return false;
}

export function watchOutsFor(entry: ClaimEntry, fallbackRisks: string[]): string[] {
  const source = entry.whatsNotGood.length ? entry.whatsNotGood : [...entry.cautions, ...fallbackRisks];
  const merged = [
    ...source.flatMap((line) => sanitizeRiskNotes(line).length ? sanitizeRiskNotes(line) : (looksLikeRawRiskDump(line) ? [] : [line.trim()])),
    ...sanitizeRiskNotes(entry.scoutBrief?.riskNotes ?? ""),
  ];
  const seen = new Set<string>();
  return merged.filter((line) => {
    const key = line.trim().toLowerCase();
    if (!key || seen.has(key) || isWatchOutFragment(line)) return false;
    seen.add(key);
    return true;
  });
}

function looksLikeRawRiskDump(line: string): boolean {
  return /\|/.test(line) || /^risks:/i.test(line.trim()) || line.length > 80;
}

export function signedClaimPercent(pct: number): string {
  const rounded = Math.round(pct);
  if (rounded > 0) return `+${rounded}%`;
  if (rounded < 0) return `−${Math.abs(rounded)}%`;
  return "0%";
}

const PENDING_COMP_STATUS = /^(pending|loading|building|queued|working|refreshing)$/i;
const FINISHED_COMP_STATUS = /^(ready|done|complete|completed|finished|none|empty|missing|unavailable|no_comps|nocomps)$/i;

function compsStillPending(entry: ClaimEntry): boolean {
  const status = (entry.commercialValueStatus || "").trim();
  if (PENDING_COMP_STATUS.test(status)) return true;
  if (FINISHED_COMP_STATUS.test(status)) return false;
  if (entry.compCount === 0) return false;
  return false;
}

export function commercialValueView(entry: ClaimEntry): {
  label: string;
  vsClaim: string;
  vsClaimTone: "up" | "down" | "flat" | "";
  basis: string;
  pending: boolean;
} | null {
  const estimate = entry.commercialValueEstimate;
  const saleOnFile = hasSaleHistory(entry.saleComps, entry.salePriceUsd);
  if (!estimate) {
    if (saleOnFile) return null;
    if (!entry.commercialValuePresent) return null;
    if (compsStillPending(entry)) {
      return { label: "Comps pending", vsClaim: "", vsClaimTone: "", basis: "", pending: true };
    }
    return { label: "No sale comps on file", vsClaim: "", vsClaimTone: "", basis: "", pending: false };
  }
  const fromRange = claimPercentFromRange(estimate.lowUsd, estimate.highUsd, entry.claimingPrice);
  let pct: number | null = fromRange;
  if (pct == null && estimate.vsClaimPercent != null) {
    pct = Math.round(estimate.vsClaimPercent);
  }
  const claimBit = entry.claimingPrice != null && entry.claimingPrice > 0
    ? `${compactMoney(entry.claimingPrice)} claim`
    : "claim";
  const vsClaim = pct == null ? "" : `${signedClaimPercent(pct)} vs. ${claimBit}`;
  const vsClaimTone = pct == null ? "" : pct > 0 ? "up" : pct < 0 ? "down" : "flat";
  return { label: estimate.label, vsClaim, vsClaimTone, basis: conciseCommercialBasis(estimate.basis), pending: false };
}

/** Keep one short commercial-value line instead of a dense paragraph. */
export function conciseCommercialBasis(basis: string): string {
  const text = basis.replace(/\s+/g, " ").trim();
  if (!text) return "";
  const first = text.split(/(?<=[.!?])\s+/)[0] ?? text;
  if (first.length <= 110) return first;
  return `${first.slice(0, 107).replace(/\s+\S*$/, "")}…`;
}

const ZONE_ABBR: Record<string, string> = {
  "america/new_york": "ET",
  "america/detroit": "ET",
  "america/indiana/indianapolis": "ET",
  "america/kentucky/louisville": "ET",
  "america/chicago": "CT",
  "america/denver": "MT",
  "america/boise": "MT",
  "america/phoenix": "MST",
  "america/los_angeles": "PT",
  "us/eastern": "ET",
  "us/central": "CT",
  "us/mountain": "MT",
  "us/pacific": "PT",
  et: "ET",
  est: "ET",
  edt: "ET",
  ct: "CT",
  cst: "CT",
  cdt: "CT",
  mt: "MT",
  mst: "MST",
  mdt: "MT",
  pt: "PT",
  pst: "PT",
  pdt: "PT",
};

/** Short timezone label. Raw IANA strings such as `America/New_York` become `ET`. */
export function shortTimeZone(zone: string): string {
  const raw = zone.replace(/\s+/g, " ").trim();
  if (!raw) return "";
  const key = raw.toLowerCase().replace(/\s+/g, "_");
  if (ZONE_ABBR[key]) return ZONE_ABBR[key];
  if (/^(et|ct|mt|pt|mst)$/i.test(raw)) return raw.toUpperCase();
  if (raw.includes("/") || raw.includes("_")) return "";
  return raw;
}

export function formatPostTime(entry: ClaimEntry): string {
  const zone = shortTimeZone(entry.postTimeZone);
  const local = entry.postTimeLocal.trim();
  const raw = entry.postTime.includes("T") ? "" : entry.postTime.trim();
  const stamp = local || raw;
  if (!stamp) return "";
  if (/\b(ET|CT|MT|PT|MST|EST|EDT|CST|CDT|MDT|PST|PDT)\b/.test(stamp)) {
    return stamp.replace(/\bAmerica\/[A-Za-z_]+(?:\/[A-Za-z_]+)?\b/g, (match) => shortTimeZone(match) || "").replace(/\s+/g, " ").trim();
  }
  if (zone) return `${stamp} ${zone}`;
  if (raw && !local) return /MT\b/.test(raw) ? raw : `${raw} MT`;
  return stamp;
}

function looksLikePastPerformance(part: string): boolean {
  const text = part.trim();
  if (!text) return true;
  if (/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/.test(text)) return true;
  if (/\b\d+(?:\.\d+)?\s*f\b/i.test(text)) return true;
  if (/\b(?:dirt|turf|synthetic|muddy|sloppy|fast|good)\b/i.test(text) && text.length < 28) return true;
  if (/^[A-Z]{2,3}$/.test(text)) return true;
  if (/\(\d{2,3}\)/.test(text)) return true;
  if (/\b\d+(?:st|nd|rd|th)\b/i.test(text) && text.length < 24) return true;
  return false;
}

function shortRiskLabel(part: string): string {
  const text = part.replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (/also[-\s]?eligible/i.test(text)) return "Also-eligible";
  if (/vet(?:erinarian)?s?'?\s*list/i.test(text) || /vet(?:'s)? list not checked/i.test(text)) return "Vet's list not checked";
  if (/layoff not checked/i.test(text)) return "Layoff not checked";
  if (/long layoff|layoff/i.test(text) && text.length < 40) return text.replace(/^risks:\s*/i, "");
  if (/scratch/i.test(text)) return "Scratched";
  if (/main track only/i.test(text)) return "Main track only";
  if (/optional claim/i.test(text)) return "Confirm claim eligibility";
  if (looksLikePastPerformance(text)) return "";
  if (text.length > 48 || /\|/.test(text)) return "";
  return text.replace(/^risks:\s*/i, "");
}

/** Turn raw pipe-delimited risk dumps into short watch-out labels. */
export function sanitizeRiskNotes(raw: string): string[] {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text) return [];
  const parts = text.split(/\s*\|\s*/);
  const labels = parts.map(shortRiskLabel).filter(Boolean);
  const seen = new Set<string>();
  return labels.filter((label) => {
    const key = label.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function sameBlackTypeText(left: string, right: string): boolean {
  const a = left.replace(/\s+/g, " ").trim().toLowerCase();
  const b = right.replace(/\s+/g, " ").trim().toLowerCase();
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

export function blackTypeSummary(entry: ClaimEntry): {
  highest: StakesGradeStep | "";
  summary: string;
  highlight: string;
} | null {
  if (!hasBlackTypeCopy(entry) && !entry.highestStakesGrade) return null;
  const grade = stakesGradeFor(entry);
  const ownLooksLikeDam = /^first dam\b/i.test(entry.ownBlackTypeText.trim());
  const horse = ownLooksLikeDam
    ? ""
    : entry.ownBlackTypeText.trim() || (entry.ownStakesWinner === true ? "Stakes winner" : entry.ownStakesPlaced === true ? "Stakes placed" : entry.ownBlackType ? "Black type" : "");
  const damRaw = entry.damBlackTypeText.trim() || entry.firstDamText.trim() || (ownLooksLikeDam ? entry.ownBlackTypeText.trim() : "") || (entry.damStakesWinner === true ? "Stakes-winning dam" : entry.damStakesPlaced === true ? "Stakes-placed dam" : entry.damBlackType ? "Black-type dam" : "");
  const dam = damRaw ? firstDamLabel(damRaw) : "";
  const summary = [
    horse && !(damRaw && sameBlackTypeText(horse, damRaw)) ? `Horse: ${horse}` : "",
    dam || "",
  ].filter(Boolean).join(" · ");
  const highlight = entry.stakesFinishNote.trim() && entry.stakesFinishNote.trim() !== horse ? entry.stakesFinishNote.trim() : "";
  if (!grade && !summary && !highlight) return null;
  return {
    highest: grade?.highest ?? "",
    summary: summary || grade?.counts || "",
    highlight,
  };
}

export function raceMetaLooksLikeStakes(value: string): boolean {
  return /^(?:horse\s+at:|at\s+\d\b)/i.test(value.trim()) || /\b(?:stakes|debutante|graded)\b/i.test(value) && /\b(?:1st|2nd|3rd|won|placed)\b/i.test(value);
}

export function auctionSalesView(entry: ClaimEntry): { lines: string[]; count: number } | null {
  const lines = saleHistoryLines(entry.saleComps, 3);
  if (!lines.length && entry.salePriceUsd != null && entry.salePriceUsd > 0) {
    lines.push(compactMoney(entry.salePriceUsd));
  }
  if (!lines.length && entry.salesHistoryText.trim() && !/^rna\b/i.test(entry.salesHistoryText)) {
    lines.push(formatSaleHistoryText(entry.salesHistoryText));
  }
  if (!lines.length) return null;
  return { lines, count: entry.compCount ?? entry.saleComps.length ?? lines.length };
}

/** Stayblz / pick score used by the Race Entries minimum-score slider. */
export function entryScore(entry: ClaimEntry): number | null {
  const candidates = [entry.stayblzScore, entry.overallScore, entry.pickScore, entry.relativeValueScore];
  for (const score of candidates) {
    if (score != null && score >= 0 && score <= 100) return score;
  }
  if (entry.valueScore != null && entry.valueScore >= 0 && entry.valueScore <= 100) return entry.valueScore;
  return null;
}

/** My Targets shows only flags that are true. Empty `No` / `—` rows stay off the card. */
export function populatedBlackTypeRows(entry: ClaimEntry): BlackTypeRow[] {
  return blackTypeRows(entry).filter((row) => row.value === true);
}
