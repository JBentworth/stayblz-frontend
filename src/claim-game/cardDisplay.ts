import type { ClaimEntry, FactorTone, ValueFactor } from "./parse";
import { MISSING_FACTOR } from "../stayblz/stayblzScore";
import { hasSaleHistory, saleHistoryLines } from "./saleHistory";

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

export function flagWord(value: BlackTypeFlag): string {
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
  const bits = [
    winCount != null ? `${winCount} win${winCount === 1 ? "" : "s"}` : entry.ownStakesWinner === true ? "Stakes winner" : "",
    placedCount != null ? `${placedCount} placed` : entry.ownStakesPlaced === true && entry.ownStakesWinner !== true ? "Stakes placed" : "",
  ].filter(Boolean);
  const gradeBit = highest === "Black-Type"
    ? (entry.ownStakesWinner === true ? "Black-type winner" : entry.ownStakesPlaced === true ? "Black-type placed" : "Black-type")
    : `${highest} ${entry.ownStakesWinner === true ? "Winner" : entry.ownStakesPlaced === true ? "Placed" : ""}`.trim();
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

export function watchOutsFor(entry: ClaimEntry, fallbackRisks: string[]): string[] {
  if (entry.whatsNotGood.length) return entry.whatsNotGood;
  const merged = [...entry.cautions, ...fallbackRisks];
  const seen = new Set<string>();
  return merged.filter((line) => {
    const key = line.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function commercialValueView(entry: ClaimEntry): {
  label: string;
  vsClaim: string;
  basis: string;
  pending: boolean;
} | null {
  const estimate = entry.commercialValueEstimate;
  const saleOnFile = hasSaleHistory(entry.saleComps, entry.salePriceUsd);
  if (!estimate) {
    if (saleOnFile) return null;
    return entry.commercialValuePresent ? { label: "Comps pending", vsClaim: "", basis: "", pending: true } : null;
  }
  let vsClaim = "";
  if (estimate.vsClaimPercent != null) {
    const pct = Math.round(estimate.vsClaimPercent);
    vsClaim = `${pct > 0 ? "+" : ""}${pct}% vs. claim`;
  } else if (entry.claimingPrice != null && entry.claimingPrice > 0) {
    const mid = estimate.lowUsd != null && estimate.highUsd != null
      ? (estimate.lowUsd + estimate.highUsd) / 2
      : estimate.lowUsd ?? estimate.highUsd;
    if (mid != null) {
      const pct = Math.round(((mid - entry.claimingPrice) / entry.claimingPrice) * 100);
      vsClaim = `${pct > 0 ? "+" : ""}${pct}% vs. ${compactMoney(entry.claimingPrice)} claim`;
    }
  }
  if (vsClaim && entry.claimingPrice != null && estimate.vsClaimPercent != null) {
    vsClaim = `${estimate.vsClaimPercent > 0 ? "+" : ""}${Math.round(estimate.vsClaimPercent)}% vs. ${compactMoney(entry.claimingPrice)} claim`;
  }
  return { label: estimate.label, vsClaim, basis: estimate.basis, pending: false };
}

export function auctionSalesView(entry: ClaimEntry): { lines: string[]; count: number } | null {
  const lines = saleHistoryLines(entry.saleComps, 3);
  if (!lines.length && entry.salePriceUsd != null && entry.salePriceUsd > 0) {
    lines.push(compactMoney(entry.salePriceUsd));
  }
  if (!lines.length && entry.salesHistoryText.trim() && !/^rna\b/i.test(entry.salesHistoryText)) {
    lines.push(entry.salesHistoryText.trim());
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
