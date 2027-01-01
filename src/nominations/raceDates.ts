import { fmtDay } from "../appTime";
import { calendarDay } from "./format";

const WEEKDAY_DATE = /\b(?:Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+(\d{4})\b/gi;
const MONTH_DATE = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+(\d{4})\b/gi;
const MONTHS: Record<string, string> = {
  january: "01",
  february: "02",
  march: "03",
  april: "04",
  may: "05",
  june: "06",
  july: "07",
  august: "08",
  september: "09",
  october: "10",
  november: "11",
  december: "12",
};

function isoFromParts(month: string, day: string, year: string): string | null {
  const mm = MONTHS[month.toLowerCase()];
  if (!mm) return null;
  return `${year}-${mm}-${day.padStart(2, "0")}`;
}

function weekdayLabel(iso: string): string {
  return fmtDay(iso, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

const REPEAT_WEEKDAY = /\b(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),\s+\1,/gi;

/** Rewrite stored weekday text from the calendar date. July 18, 2026 is a Saturday. */
export function datedRaceText(value: string): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return "";
  const withWeekday = text.replace(WEEKDAY_DATE, (match, month: string, day: string, year: string) => {
    const iso = isoFromParts(month, day, year);
    return iso ? weekdayLabel(iso) || match : match;
  });
  const rewritten = /\b(?:Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)\b/i.test(withWeekday)
    ? withWeekday
    : withWeekday.replace(MONTH_DATE, (match, month: string, day: string, year: string) => {
        const iso = isoFromParts(month, day, year);
        return iso ? weekdayLabel(iso) || match : match;
      });
  return rewritten.replace(REPEAT_WEEKDAY, "$1,");
}

/** Stored TBA lines such as `Finals; TBA` become a plain Dates TBA. */
export function raceDateOrTba(value: string): string {
  const text = datedRaceText(value);
  if (!text) return "";
  if (/^(?:(?:trials?|finals?)\s*;\s*)?tba\.?$/i.test(text)) return "Dates TBA";
  return text.replace(/\b(?:trials?|finals?)\s*;\s*tba\b/gi, "Dates TBA");
}

export type PaymentRow = {
  label: string;
  dueOn: string | null;
  amountCents: number | null;
  dueNote: string;
  kind: string;
};

/** One row per payment. Later copies of the same label, date, and amount drop. */
export function dedupePayments<T extends PaymentRow>(rows: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    const key = [row.label.trim().toLowerCase(), calendarDay(row.dueOn) || row.dueNote.trim().toLowerCase(), row.amountCents ?? "", row.kind.trim().toLowerCase()].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}
