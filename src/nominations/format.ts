import { fmtDay, zoneParts } from "../appTime";
import type { PaymentStatus, ProfileFix, ScheduleItem } from "./api";

/** Expected foals use the dam's profile: "Example Mare 2027 foal". */
export function horseLabel(item: Pick<ScheduleItem, "horseName" | "expectedFoal" | "damName" | "foalYear">): string {
  if (item.expectedFoal && item.damName && item.foalYear) return `${item.damName} ${item.foalYear} foal`;
  return item.horseName;
}

export function moneyCents(cents: number | null): string {
  if (cents === null) return "Amount not stated";
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function dayLabel(iso: string | null, empty = "Due date not stated"): string {
  if (!iso) return empty;
  return fmtDay(iso);
}

const BASIS: Record<string, string> = {
  postmark: "Postmark",
  received: "Received by",
  postmark_or_walk_in: "Postmark or walk-in",
  unknown: "Basis not stated",
};

export function basisLabel(basis: string): string {
  return BASIS[basis] || (basis ? basis.replaceAll("_", " ") : "Basis not stated");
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
  const ordered = orderTimeline(steps);
  const rows: TimelineRow<T>[] = [];
  let marked = false;
  for (const step of ordered) {
    if (!marked && (!step.on || step.on >= today)) {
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

/** Suggestion copy from the API, written as a sentence. A gap that already has a button is one short line. */
export function suggestionReason(text: string, fixes: Pick<ProfileFix, "field" | "label">[]): string {
  const same = fixes.find((fix) => fix.label.trim() === text.trim());
  if (same) return MISSING[same.field] ?? "A profile detail is missing";
  return text
    .replace(/^Foaled (\d{4}) -> (.+) crop$/, "Foaled $1 · eligible for the $2 crop")
    .replace(/^Foaled (\d{4}) -> yearling race$/, "Foaled $1 · eligible as a yearling")
    .replace(/^Foaled (\d{4}) -> foal of that year$/, "Foaled $1 · eligible as a foal of that year")
    .replace(/^Foaled (\d{4}) -> (\d+)-year-old race$/, "Foaled $1 · eligible for a $2-year-old race")
    .replace(/^Foaled (\d{4}) -> age (\d+) is inside (.+)$/, "Foaled $1 · age $2 is inside $3");
}
