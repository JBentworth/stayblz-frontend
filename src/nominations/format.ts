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
