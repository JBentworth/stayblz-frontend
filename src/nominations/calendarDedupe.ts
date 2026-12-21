import type { ScheduleItem } from "./api";
import type { CalItem } from "./MonthBoard";

const GENERIC_LABEL =
  /^(deadline|nomination|payment|original nomination|new nomination|sustaining(?: payment)?|late nomination|late payment|supplement|entry fee|trial entry)$/i;

/** Same stake whether one copy still has a leading year, such as "2027 New Mexican…". */
export function stakeNameKey(name: string): string {
  return name.replace(/^\d{4}\s+/, "").replace(/\s+/g, " ").trim().toLowerCase();
}

function hasYearPrefix(name: string): boolean {
  return /^\d{4}\s+/.test(name.trim());
}

function labelText(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function isGenericLabel(label: string): boolean {
  const text = labelText(label);
  return !text || GENERIC_LABEL.test(text);
}

/** Higher means a fee, a longer published line, or a label that is not just "Nomination". */
export function labelRichness(label: string, amountCents: number | null = null): number {
  const text = labelText(label);
  let score = text.length;
  if (/\$\s*[\d,]/.test(text)) score += 1000;
  if (amountCents != null && amountCents > 0) score += 500;
  if (!isGenericLabel(text)) score += 100;
  return score;
}

function sameDeadlineLabel(left: string, right: string): boolean {
  const a = labelText(left).toLowerCase();
  const b = labelText(right).toLowerCase();
  if (a === b) return true;
  if (isGenericLabel(left) || isGenericLabel(right)) return true;
  if (a && b && (a.includes(b) || b.includes(a))) return true;
  return false;
}

function preferCalendarItem(current: CalItem, next: CalItem): CalItem {
  const currentScore = labelRichness(current.detail);
  const nextScore = labelRichness(next.detail);
  if (nextScore !== currentScore) return nextScore > currentScore ? mergeCalendarItem(next, current) : mergeCalendarItem(current, next);
  if (hasYearPrefix(current.title) !== hasYearPrefix(next.title)) {
    return hasYearPrefix(current.title) ? mergeCalendarItem(next, current) : mergeCalendarItem(current, next);
  }
  return mergeCalendarItem(current, next);
}

function mergeCalendarItem(keep: CalItem, other: CalItem): CalItem {
  return {
    ...keep,
    title: hasYearPrefix(keep.title) && !hasYearPrefix(other.title) ? other.title : keep.title,
    detail: labelRichness(keep.detail) >= labelRichness(other.detail) ? keep.detail : other.detail,
    href: keep.href || other.href,
  };
}

/**
 * One row per matching stake, date, and kind. A year-prefixed copy and a richer fee line
 * collapse together. Separate dates, stakes, or published fee lines stay.
 */
export function dedupeCalendarItems(items: CalItem[]): CalItem[] {
  const kept: CalItem[] = [];
  for (const item of items) {
    const index = kept.findIndex(
      (other) =>
        other.dueOn === item.dueOn &&
        stakeNameKey(other.title) === stakeNameKey(item.title) &&
        (other.kind ?? "deadline") === (item.kind ?? "deadline") &&
        sameDeadlineLabel(other.detail, item.detail),
    );
    if (index < 0) kept.push(item);
    else kept[index] = preferCalendarItem(kept[index], item);
  }
  return kept;
}

function scheduleHorseKey(item: ScheduleItem): string {
  return (item.horseId || item.horseName || item.damName).trim().toLowerCase();
}

function preferScheduleItem(current: ScheduleItem, next: ScheduleItem): ScheduleItem {
  const currentScore = labelRichness(current.label, current.amountCents);
  const nextScore = labelRichness(next.label, next.amountCents);
  const keep = nextScore > currentScore ? next : current;
  const other = keep === next ? current : next;
  return {
    ...keep,
    raceName: hasYearPrefix(keep.raceName) && !hasYearPrefix(other.raceName) ? other.raceName : keep.raceName,
    amountCents: keep.amountCents ?? other.amountCents,
    label: labelRichness(keep.label, keep.amountCents) >= labelRichness(other.label, other.amountCents) ? keep.label : other.label,
  };
}

/** Upcoming-deadline rows for the same horse, stake, and date collapse to the richer fee line. */
export function dedupeScheduleItems(items: ScheduleItem[]): ScheduleItem[] {
  const kept: ScheduleItem[] = [];
  for (const item of items) {
    const index = kept.findIndex(
      (other) =>
        scheduleHorseKey(other) === scheduleHorseKey(item) &&
        (other.dueOn ?? "") === (item.dueOn ?? "") &&
        stakeNameKey(other.raceName) === stakeNameKey(item.raceName) &&
        other.eventKind === item.eventKind &&
        sameDeadlineLabel(other.label, item.label),
    );
    if (index < 0) kept.push(item);
    else kept[index] = preferScheduleItem(kept[index], item);
  }
  return kept;
}
