import type { PersonStats, StatRow } from "./formfavApi";

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function rate(row: StatRow): number {
  if (typeof row.winRate === "number" && Number.isFinite(row.winRate)) return row.winRate;
  const starts = count(row.totalStarts ?? row.starts);
  const wins = count(row.wins);
  return starts ? wins / starts : 0;
}

/** Best surface is the one with a win. A 0-win row is never called best. */
export function bestWinningCondition(conditions: StatRow[] | null | undefined): string | null {
  const rows = (conditions ?? []).filter((row) => count(row.wins) > 0 && String(row.condition ?? "").trim());
  if (!rows.length) return null;
  rows.sort((a, b) => rate(b) - rate(a) || count(b.wins) - count(a.wins) || count(b.totalStarts ?? b.starts) - count(a.totalStarts ?? a.starts));
  return String(rows[0].condition).trim();
}

export function laterDay(a: string | null | undefined, b: string | null | undefined): string | null {
  const left = (a ?? "").slice(0, 10);
  const right = (b ?? "").slice(0, 10);
  if (!left) return right || null;
  if (!right) return left;
  return left >= right ? left : right;
}

export function careerBestLine(career: Pick<PersonStats, "bestCondition" | "worstCondition" | "conditions">): string | null {
  const derived = bestWinningCondition(career.conditions);
  const named = (career.bestCondition ?? "").trim();
  const namedRow = (career.conditions ?? []).find((row) => String(row.condition ?? "").trim().toLowerCase() === named.toLowerCase());
  const best = derived || (named && (!namedRow || count(namedRow.wins) > 0) ? named : "");
  const worst = (career.worstCondition ?? "").trim();
  if (!best && !worst) {
    return career.conditions?.length ? "No winning surface on file yet." : null;
  }
  if (!best) return worst ? `No winning surface on file yet · weakest on ${worst}` : "No winning surface on file yet.";
  return worst ? `Best on ${best} · weakest on ${worst}` : `Best on ${best}`;
}
