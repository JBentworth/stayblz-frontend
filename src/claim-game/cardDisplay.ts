import type { ClaimEntry } from "./parse";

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
      entry.firstDamText.trim(),
  );
}
