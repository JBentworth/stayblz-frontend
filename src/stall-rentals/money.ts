export function moneyCents(cents: number): string {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function dollarsToCents(value: string): number | null {
  const trimmed = value.trim().replace(/[$,]/g, "");
  if (!trimmed) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const cents = Math.round(Number(trimmed) * 100);
  return Number.isFinite(cents) && cents >= 0 ? cents : null;
}

export function centsToDollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function stallWord(count: number): string {
  return count === 1 ? "1 stall" : `${count} stalls`;
}

export function periodLabel(period: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  if (!match) return period;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return date.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function dayLabel(day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!match) return day;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  return date.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function methodLabel(method: string): string {
  if (method === "cash") return "Cash";
  if (method === "check") return "Check";
  if (method === "transfer") return "Bank transfer";
  return "Other";
}

export function balanceLine(balanceCents: number, role: "landlord" | "renter"): string {
  if (balanceCents === 0) return "Paid up";
  if (balanceCents > 0) {
    return role === "landlord" ? `Owes you ${moneyCents(balanceCents)}` : `You owe ${moneyCents(balanceCents)}`;
  }
  const credit = moneyCents(Math.abs(balanceCents));
  return role === "landlord" ? `Credit ${credit}` : `Credit ${credit}`;
}
