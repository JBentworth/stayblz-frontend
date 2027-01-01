import { fmtDay, zoneParts } from "../appTime";
import type { PaymentStatus, ProfileFix, ScheduleItem } from "./api";

/** Expected foals use the dam's profile: "Example Mare 2027 foal". */
export function horseLabel(item: Pick<ScheduleItem, "horseName" | "expectedFoal" | "damName" | "foalYear">): string {
  if (item.expectedFoal && item.damName && item.foalYear) return `${item.damName} ${item.foalYear} foal`;
  return item.horseName;
}

export function moneyCents(cents: number | null): string {
  if (cents === null) return "Amount not listed";
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** Calendar day from an API date or timestamp. */
export function calendarDay(value: string | null | undefined): string | null {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value ?? "");
  return match ? match[1] : null;
}

export function dayLabel(iso: string | null, empty = "Due date not stated"): string {
  if (!iso) return empty;
  return fmtDay(iso);
}

/** The credit line names the site the source URL actually opens. */
export function sourceLinkLabel(href: string): string {
  try {
    const host = new URL(href).hostname.replace(/^www\./, "");
    if (host === "wikipedia.org" || host.endsWith(".wikipedia.org")) return "Wikipedia";
    return host || "Official site";
  } catch {
    return "Official site";
  }
}

/** Whole days from today in Mountain Time until a calendar date. Negative means it has passed. */
export function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  const today = todayIso().split("-").map(Number);
  const due = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const now = Date.UTC(today[0], today[1] - 1, today[2]);
  return Math.round((due - now) / 86_400_000);
}

/** "Sustaining due in 12 days". Empty when there is no date. */
export function dueChip(kind: string, iso: string | null): string {
  const days = daysUntil(iso);
  if (days === null) return "";
  const name = kind ? paymentKindLabel(kind) : "Payment";
  if (days === 0) return `${name} due today`;
  if (days === 1) return `${name} due tomorrow`;
  if (days > 1) return `${name} due in ${days} days`;
  return `${name} date has passed`;
}

function purseMoney(cents: number): string {
  const whole = cents % 100 === 0;
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: whole ? 0 : 2,
    minimumFractionDigits: whole ? 0 : 2,
  });
}

/** Purse or estimated value, only when the payload includes a positive amount. */
export function purseLine(added: number | null, estimated: number | null): { label: string; amount: string } | null {
  if (added !== null && added > 0) return { label: "Purse", amount: purseMoney(added) };
  if (estimated !== null && estimated > 0) return { label: "Estimated value", amount: purseMoney(estimated) };
  return null;
}

/** Shop cards label the figure as added or estimated. A missing purse stays TBA. */
export function shopPurseLabel(added: number | null, estimated: number | null): string {
  if (added !== null && added > 0) return `${purseMoney(added)} added`;
  if (estimated !== null && estimated > 0) return `${purseMoney(estimated)} est.`;
  return "Purse TBA";
}

export function distanceLabel(distance: string): string {
  return distance
    .replace(/\byards\b/gi, "yds")
    .replace(/\byard\b/gi, "yd")
    .replace(/\s+/g, " ")
    .trim();
}

function agePhrase(min: number | null, max: number | null) {
  if (min == null && max == null) return "";
  if (min != null && max != null && min === max) return min === 2 ? "2-year-olds" : min === 3 ? "3-year-olds" : `${min}-year-olds`;
  if (min != null && max == null) return `${min} & up`;
  if (min != null && max != null) return `${min} to ${max}`;
  return max != null ? `up to ${max}` : "";
}

function sexRule(sexes: string[]) {
  const set = new Set(sexes.map((sex) => sex.toLowerCase()));
  if (!set.size) return "open";
  const female = set.has("filly") || set.has("mare");
  const male = set.has("colt") || set.has("gelding") || set.has("stallion") || set.has("horse") || set.has("ridgling");
  if (female && male) return "open";
  if (set.has("filly") && set.has("mare")) return "female";
  if (set.has("filly")) return "filly";
  if (set.has("mare")) return "mare";
  if (set.has("colt") && set.has("gelding")) return "male";
  if (set.has("gelding")) return "gelding";
  if (male) return "male";
  return "open";
}

function sexPhrase(rule: string) {
  if (rule === "filly") return "Fillies";
  if (rule === "mare") return "Mares";
  if (rule === "female") return "Fillies & Mares";
  if (rule === "male") return "Colts & Geldings";
  if (rule === "gelding") return "Geldings";
  if (rule === "colt") return "Colts";
  return "";
}

/** Same summary the backend eligibility check prints, such as `3 & up` or `3 & up · Fillies & Mares`. */
export function eligibilitySummary(sexes: string[], ageMin: number | null, ageMax: number | null): string {
  return [agePhrase(ageMin, ageMax), sexPhrase(sexRule(sexes))].filter(Boolean).join(" · ") || "Open";
}

export function conditionsLine(sexes: string[], ageMin: number | null, ageMax: number | null, note: string, distance = "", summary = ""): string {
  const phrase = summary || eligibilitySummary(sexes, ageMin, ageMax);
  const span = distance
    .replace(/\byards\b/gi, "yds")
    .replace(/\byard\b/gi, "yd")
    .replace(/\s+/g, " ")
    .trim();
  if (phrase === "Open" && !summary) return [span || note].filter(Boolean).join(" · ");
  return [phrase, span].filter(Boolean).join(" · ");
}

const BASIS: Record<string, string> = {
  postmark: "Postmark",
  received: "Received by",
  postmark_or_walk_in: "Postmark or walk-in",
  unknown: "Basis not listed",
};

export function basisLabel(basis: string): string {
  const key = basis.trim().toLowerCase();
  if (!key || key === "unknown") return "";
  return BASIS[key] || basis.replaceAll("_", " ");
}

/** Prefer the payment kind when the stored label already repeats the date and amount. */
export function paymentTitle(label: string, kind = ""): string {
  const text = label.trim();
  const named = kind ? paymentKindLabel(kind) : "";
  if (!text) return named || "Payment";
  const repeatsFacts = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\d{4}-\d{2}-\d{2}|\$\s*\d/i.test(text);
  if (repeatsFacts && named) return named;
  return text;
}

/** Next payment still due today or later. Falls back to the first dated row. */
export function nextUpcomingPayment<T extends { dueOn: string | null; kind?: string; paymentKind?: string; label?: string }>(
  rows: T[],
  today = todayIso(),
): T | null {
  const upcoming = rows
    .filter((row) => row.dueOn && row.dueOn >= today)
    .sort((a, b) => String(a.dueOn).localeCompare(String(b.dueOn)));
  return upcoming[0] ?? rows.find((row) => row.dueOn) ?? rows[0] ?? null;
}

export function graceLabel(days: number | null, note: string): string {
  const parts = [days === null ? "" : days === 1 ? "1-day grace" : `${days}-day grace`, note].filter(Boolean);
  return parts.join(". ");
}

export function isPaid(status: PaymentStatus): boolean {
  return status === "paid" || status === "confirmed";
}

export function paidLabel(status: PaymentStatus): string {
  if (status === "paid" || status === "confirmed") return "Paid";
  if (status === "mailed") return "Mailed";
  if (status === "planned") return "Planned";
  if (status === "not_applicable") return "Not due for this horse";
  return "Unpaid";
}

export function siteName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function iso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Today in Mountain Time, as a calendar date. */
export function todayIso(): string {
  const now = zoneParts();
  return iso(now.year, now.month, now.day);
}

export function plusDays(day: string, count: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, date + count));
  return next.toISOString().slice(0, 10);
}

export function inWindow(dueOn: string | null, window: "week" | "month" | "unpaid", status: PaymentStatus): boolean {
  if (window === "unpaid") return !isPaid(status) && status !== "not_applicable";
  if (!dueOn) return false;
  const today = todayIso();
  if (window === "week") return dueOn >= today && dueOn <= plusDays(today, 6);
  return dueOn >= today && dueOn <= plusDays(today, 30);
}

const STATUS_LABEL: Record<string, string> = {
  nominated: "Nominated",
  considering: "Considering",
  late_nominated: "Late nominated",
  supplemented: "Supplemented",
  withdrawn: "Withdrawn",
  ineligible: "Ineligible",
};

export function nominationLabel(status: string): string {
  return STATUS_LABEL[status] || "Nominated";
}

const PAYMENT_KIND: Record<string, string> = {
  original_nomination: "Original nomination",
  new_nomination: "New nomination",
  sustaining: "Sustaining",
  late_nomination: "Late nomination",
  late_payment: "Late payment",
  double_payment: "Double payment",
  double_late: "Double late",
  supplement: "Supplement",
  entry_fee: "Entry fee",
  trial_entry_fee: "Trial entry",
  other: "Other",
};

/** Deadline kind, written as a payment name. */
export function paymentKindLabel(kind: string): string {
  if (PAYMENT_KIND[kind]) return PAYMENT_KIND[kind];
  if (!kind) return "Payment";
  const words = kind.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export type EventKind = "deadline" | "trial" | "final" | "consolation" | "stakes_day" | "entry_box";
export type EventGroup = "deadlines" | "trials" | "finals" | "stakes";

const KINDS = new Set<EventKind>(["deadline", "trial", "final", "consolation", "stakes_day", "entry_box"]);

export function eventKind(value: unknown): EventKind {
  const text = typeof value === "string" ? value : "";
  if (text === "stakes") return "stakes_day";
  return KINDS.has(text as EventKind) ? (text as EventKind) : "deadline";
}

/** Prefer a real event kind. `event` and `race` are schedule wrappers, and `stakes` is the filter name for a stakes day. */
export function eventKindFrom(...values: unknown[]): EventKind {
  for (const value of values) {
    const text = typeof value === "string" ? value : "";
    if (!text || text === "event" || text === "race") continue;
    if (text === "stakes") return "stakes_day";
    if (KINDS.has(text as EventKind)) return text as EventKind;
  }
  return "deadline";
}

export function eventGroup(kind: EventKind): EventGroup {
  if (kind === "trial") return "trials";
  if (kind === "final" || kind === "consolation") return "finals";
  if (kind === "stakes_day") return "stakes";
  return "deadlines";
}

export function eventLabel(kind: EventKind): string {
  if (kind === "trial") return "Trials";
  if (kind === "final") return "Final";
  if (kind === "consolation") return "Consolation";
  if (kind === "stakes_day") return "Stakes";
  if (kind === "entry_box") return "Entry";
  return "Deadline";
}

const TYPE_ORDER: EventKind[] = ["deadline", "entry_box", "trial", "consolation", "final", "stakes_day"];

/** Date order, then type. Same date and type keep their incoming order. */
export function orderTimeline<T extends { on: string | null; kind: EventKind }>(steps: T[]): T[] {
  return steps
    .map((step, index) => ({ step, index }))
    .sort((a, b) => {
      const ad = a.step.on || "9999-99-99";
      const bd = b.step.on || "9999-99-99";
      if (ad !== bd) return ad < bd ? -1 : 1;
      const types = TYPE_ORDER.indexOf(a.step.kind) - TYPE_ORDER.indexOf(b.step.kind);
      return types || a.index - b.index;
    })
    .map((item) => item.step);
}

export type TimelineRow<T> = { marker: "today" } | { marker: "step"; step: T };

/** Today sits between steps before today and steps on or after today. */
export function timelineWithToday<T extends { on: string | null; kind: EventKind }>(steps: T[], today: string): TimelineRow<T>[] {
  const ordered = orderTimeline(steps.map((step) => ({ ...step, on: calendarDay(step.on) })));
  const rows: TimelineRow<T>[] = [];
  let marked = false;
  for (const step of ordered) {
    const day = calendarDay(step.on);
    if (!marked && (!day || day >= today)) {
      rows.push({ marker: "today" });
      marked = true;
    }
    rows.push({ marker: "step", step });
  }
  if (!marked) rows.push({ marker: "today" });
  return rows;
}

const MISSING: Record<string, string> = {
  stateBred: "Foaling state missing",
  foalingState: "Foaling state missing",
  foaledYear: "Foaling year missing",
  breed: "Breed missing",
  sex: "Sex missing",
  sire: "Sire missing",
  coverDate: "Cover date missing",
  inFoal: "In-foal status missing",
  inFoalTo: "In-foal status missing",
};

function ageRangeLabel(range: string): string {
  const trimmed = range.trim();
  const open = /^(\d+)\s*-\s*$/.exec(trimmed);
  if (open) return `${open[1]} and up`;
  const closed = /^(\d+)\s*-\s*(\d+)$/.exec(trimmed);
  if (closed) return closed[1] === closed[2] ? `${closed[1]}-year-olds` : `ages ${closed[1]} to ${closed[2]}`;
  return trimmed.replace(/-$/, " and up");
}

/** Suggestion copy from the API, written as a sentence. A gap that already has a button is one short line. */
export function suggestionReason(
  text: string,
  fixes: Pick<ProfileFix, "field" | "label">[],
  currentAge?: number | null,
): string {
  const same = fixes.find((fix) => fix.label.trim() === text.trim());
  if (same) return MISSING[same.field] ?? "A profile detail is missing";
  const rewritten = text
    .replace(/^Foaled (\d{4}) -> (.+) crop$/, "Foaled $1 · eligible for the $2 crop")
    .replace(/^Foaled (\d{4}) -> yearling race$/, "Foaled $1 · eligible as a yearling")
    .replace(/^Foaled (\d{4}) -> foal of that year$/, "Foaled $1 · eligible as a foal of that year")
    .replace(/^Foaled (\d{4}) -> (\d+)-year-old race$/, "Foaled $1 · eligible for a $2-year-old race")
    .replace(/^Foaled (\d{4}) -> age (\d+) is inside (.+)$/, (_all, foaled: string, age: string, range: string) => {
      const raceAge = Number(age);
      const rangeText = ageRangeLabel(range);
      if (currentAge != null && Number.isFinite(currentAge) && currentAge !== raceAge) {
        return `Foaled ${foaled} · age ${currentAge} now · age ${raceAge} for this race · fits ${rangeText}`;
      }
      return `Foaled ${foaled} · age ${raceAge} fits ${rangeText}`;
    });
  return rewritten;
}
