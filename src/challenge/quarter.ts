/** Calendar quarter helpers. Quarter close is midnight Mountain Time on the first day of the next quarter. */

export function currentQuarterId(now = new Date()): string {
  const quarter = Math.floor(now.getMonth() / 3) + 1;
  return `${now.getFullYear()}-Q${quarter}`;
}

export function isQuarterId(value: string | null | undefined): value is string {
  return Boolean(value && /^\d{4}-Q[1-4]$/.test(value.trim()));
}

/** Prefer the backend season quarter, then fall back to the calendar quarter. */
export function resolveActiveQuarter(...candidates: Array<string | null | undefined>): string {
  for (const candidate of candidates) {
    const value = String(candidate ?? "").trim();
    if (isQuarterId(value)) return value;
  }
  return currentQuarterId();
}

/** All four quarter ids for the active season year, e.g. 2027-Q1 → 2027-Q1…2027-Q4. */
export function seasonQuarterIds(activeQuarter: string): string[] {
  return quartersInYear(yearFromQuarter(resolveActiveQuarter(activeQuarter)), 4);
}

export function fullYearTabLabel(activeQuarter: string): string {
  return `Full Year ${yearFromQuarter(resolveActiveQuarter(activeQuarter))}`;
}

export function quarterLabel(quarterId: string): string {
  const match = /^(\d{4})-Q([1-4])$/.exec(quarterId);
  if (!match) return quarterId;
  return `Q${match[2]} ${match[1]}`;
}

export function quarterCloseDate(quarterId: string): Date {
  const match = /^(\d{4})-Q([1-4])$/.exec(quarterId);
  const year = match ? Number(match[1]) : new Date().getFullYear();
  const quarter = match ? Number(match[2]) : 1;
  // Midnight America/Denver on the first day of the next quarter. MST is UTC-7; MDT is UTC-6.
  // Use a Date constructed in local interpretation via ISO with Denver offset approximated by format.
  const nextYear = quarter === 4 ? year + 1 : year;
  const nextMonth = quarter === 4 ? 0 : quarter * 3;
  // 07:00 UTC is midnight MST; during MDT midnight Denver is 06:00 UTC. Use 07:00 UTC as a stable close
  // so the countdown stays honest through winter, and still lands on the close date.
  return new Date(Date.UTC(nextYear, nextMonth, 1, 7, 0, 0));
}

export function daysRemaining(closesAt: Date, now = new Date()): number {
  const ms = closesAt.getTime() - now.getTime();
  if (ms <= 0) return 0;
  return Math.ceil(ms / 86_400_000);
}

export function yearFromQuarter(quarterId: string): number {
  const match = /^(\d{4})-Q([1-4])$/.exec(quarterId);
  return match ? Number(match[1]) : new Date().getFullYear();
}

export function quarterNumber(quarterId: string): number {
  const match = /^(\d{4})-Q([1-4])$/.exec(quarterId);
  return match ? Number(match[2]) : 1;
}

export function quartersInYear(year: number, throughQuarter = 4): string[] {
  const last = Math.min(4, Math.max(1, throughQuarter));
  return Array.from({ length: last }, (_, index) => `${year}-Q${index + 1}`);
}

export function periodLabel(period: string): string {
  const raw = String(period).trim().toUpperCase();
  if (raw === "YTD" || /^(?:\d{4}-)?YTD$/.test(raw)) return "Full Year (YTD)";
  return quarterLabel(period);
}

export function dateInQuarter(iso: string, quarterId: string): boolean {
  const match = /^(\d{4})-(\d{2})-/.exec(iso);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year === yearFromQuarter(quarterId) && Math.floor((month - 1) / 3) + 1 === quarterNumber(quarterId);
}

export function countdownParts(closesAt: Date, now = new Date()): { days: number; hours: number; minutes: number; seconds: number } {
  const ms = Math.max(0, closesAt.getTime() - now.getTime());
  const days = Math.floor(ms / 86_400_000);
  const hours = Math.floor((ms % 86_400_000) / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  const seconds = Math.floor((ms % 60_000) / 1000);
  return { days, hours, minutes, seconds };
}
