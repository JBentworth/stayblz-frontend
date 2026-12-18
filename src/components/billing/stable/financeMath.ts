import { zoneDateInput } from "../../../appTime";
/** Period math for the Barn office dashboard. Amounts stay in cents. Missing data stays missing. */

export type PeriodId = "30" | "90" | "ytd" | "all";

/** Today in Utah as a plain local Date at noon, so getFullYear/getMonth/getDate give the Utah date (app rule: Utah time). */
export function utahToday() {
  return new Date(`${zoneDateInput()}T12:00:00`);
}

export function isoDate(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dayOf(value: string | null | undefined) {
  return value ? value.slice(0, 10) : "";
}

export function bounds(period: PeriodId, today: Date) {
  const to = isoDate(today);
  if (period === "all") return { from: null as string | null, to };
  if (period === "ytd") return { from: `${today.getFullYear()}-01-01`, to };
  const start = new Date(today);
  start.setDate(start.getDate() - (period === "30" ? 29 : 89));
  return { from: isoDate(start), to };
}

export function priorBounds(period: PeriodId, today: Date) {
  if (period === "all") return null;
  const current = bounds(period, today);
  if (!current.from) return null;
  const start = new Date(`${current.from}T00:00:00`);
  const end = new Date(`${current.to}T00:00:00`);
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (days - 1));
  return { from: isoDate(prevStart), to: isoDate(prevEnd) };
}

export function inSpan(day: string, from: string | null, to: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  if (from && day < from) return false;
  return day <= to;
}

export function daysLate(dueOn: string, today: string) {
  const due = Date.parse(`${dueOn}T00:00:00`);
  const now = Date.parse(`${today}T00:00:00`);
  if (!Number.isFinite(due) || !Number.isFinite(now) || now <= due) return 0;
  return Math.round((now - due) / 86_400_000);
}

export function monthKeys(from: string, to: string) {
  const start = new Date(`${from.slice(0, 7)}-01T00:00:00`);
  const end = new Date(`${to.slice(0, 7)}-01T00:00:00`);
  const keys: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && keys.length < 24) {
    keys.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`);
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return keys;
}
