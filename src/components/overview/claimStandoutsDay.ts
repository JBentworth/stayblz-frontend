import { fmtDay, zoneDateInput } from "../../appTime";

function shiftIsoDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** Dashboard Claim Game subtitle: today's, tomorrow's, or the actual race date. */
export function claimStandoutsDayLabel(
  rows: { raceDate?: string | null }[] | null | undefined,
  today = zoneDateInput(),
): string {
  const dates = [...new Set((rows ?? []).map((row) => (row.raceDate ?? "").slice(0, 10)).filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day)))].sort();
  if (!dates.length || dates.includes(today)) return "today's";
  const tomorrow = shiftIsoDate(today, 1);
  if (dates.every((day) => day === tomorrow) || dates[0] === tomorrow) return "tomorrow's";
  return fmtDay(dates[0], { month: "short", day: "numeric" });
}

export function claimStandoutsSubtitle(rows: { raceDate?: string | null }[] | null | undefined, today = zoneDateInput()): string {
  return `Value standouts from ${claimStandoutsDayLabel(rows, today)} claiming races`;
}
