import { MISSING } from "./copy";

export function missingText(value: unknown): string {
  if (value == null) return MISSING;
  if (typeof value === "string" && !value.trim()) return MISSING;
  return String(value);
}

export function moneyFromCents(cents: unknown): string {
  if (typeof cents !== "number" || !Number.isFinite(cents)) return MISSING;
  const sign = cents < 0 ? "-" : "";
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

export function pctFromProb(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return MISSING;
  return `${(value * 100).toFixed(1)}%`;
}

export function hitRateLabel(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return MISSING;
  return `${value.toFixed(1)}%`;
}

export function roiLabel(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return MISSING;
  const pct = value * 100;
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(1)}%`;
}

export function evLabel(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return MISSING;
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(3)}`;
}

export function dollarsToCents(raw: string): number | null {
  const text = raw.trim().replace(/^\$/, "");
  if (!text) return null;
  const amount = Number(text);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100);
}

export function centsToDollarsInput(cents: unknown): string {
  if (typeof cents !== "number" || !Number.isFinite(cents) || cents <= 0) return "";
  return (cents / 100).toFixed(2);
}
