import type { PaymentStatus } from "./api";
import { isPaid, isSettling, orderTimeline, type EventKind } from "./format";

const POINTED = new Set(["nominated", "considering", "late_nominated", "supplemented"]);

export type RaceYearRow = {
  id: string;
  date: string;
  raceId: string;
  raceName: string;
  kind: EventKind;
  label: string;
  amountCents: number | null;
  paymentStatus: PaymentStatus | null;
  payeeName: string;
  paymentUrl: string | null;
  howToPay: string;
  deadlineId: string;
};

type DeadlineLike = {
  id: string;
  label: string;
  dueOn: string | null;
  amountCents: number | null;
  paymentStatus: PaymentStatus;
  eventKind?: EventKind;
  payeeName?: string;
  paymentUrl?: string | null;
  howToPay?: string;
};

type NominationLike = {
  raceId: string;
  raceName: string;
  status: string;
  deadlines: DeadlineLike[];
};

type ScheduleLike = {
  raceId: string;
  raceName: string;
  deadlineId: string;
  label: string;
  eventKind: EventKind;
  dueOn: string | null;
  amountCents: number | null;
  paymentStatus: PaymentStatus;
  payeeName: string;
  paymentUrl: string | null;
  howToPay: string;
};

export type RaceYearSummary = {
  raceCount: number;
  next: RaceYearRow | null;
  paidCents: number;
  owedCents: number;
  allPaidUp: boolean;
  /** A check for this year is in the mail: nothing owed, but not paid up yet either. */
  mailed: boolean;
};

export function isPointed(status: string): boolean {
  return POINTED.has(status);
}

function isMoneyRow(row: RaceYearRow): boolean {
  return row.kind === "deadline" && row.paymentStatus !== "not_applicable";
}

/** Deadlines and race-day events for pointed nominations, one row per id. */
export function assembleRaceYear(schedule: ScheduleLike[], nominations: NominationLike[]): RaceYearRow[] {
  const known = new Map(nominations.map((item) => [item.raceId, item.status]));
  const rows: RaceYearRow[] = [];
  const seen = new Set<string>();
  function add(row: RaceYearRow) {
    if (!row.date || seen.has(row.id)) return;
    seen.add(row.id);
    rows.push(row);
  }
  for (const item of schedule) {
    const status = known.get(item.raceId);
    if (status && !isPointed(status)) continue;
    const id = item.eventKind === "deadline" && item.deadlineId ? item.deadlineId : `${item.raceId}:${item.eventKind}:${item.dueOn}:${item.label}`;
    add({
      id,
      date: item.dueOn ?? "",
      raceId: item.raceId,
      raceName: item.raceName,
      kind: item.eventKind,
      label: item.label,
      amountCents: item.eventKind === "deadline" ? item.amountCents : null,
      paymentStatus: item.eventKind === "deadline" ? item.paymentStatus : null,
      payeeName: item.payeeName,
      paymentUrl: item.paymentUrl,
      howToPay: item.howToPay,
      deadlineId: item.deadlineId,
    });
  }
  for (const nomination of nominations) {
    if (!isPointed(nomination.status)) continue;
    for (const deadline of nomination.deadlines) {
      const kind = deadline.eventKind ?? "deadline";
      const id = deadline.id || `${nomination.raceId}:${kind}:${deadline.dueOn}:${deadline.label}`;
      add({
        id,
        date: deadline.dueOn ?? "",
        raceId: nomination.raceId,
        raceName: nomination.raceName,
        kind,
        label: deadline.label,
        amountCents: kind === "deadline" ? deadline.amountCents : null,
        paymentStatus: kind === "deadline" ? deadline.paymentStatus : null,
        payeeName: deadline.payeeName ?? "",
        paymentUrl: deadline.paymentUrl ?? null,
        howToPay: deadline.howToPay ?? "",
        deadlineId: kind === "deadline" ? deadline.id : "",
      });
    }
  }
  return rows;
}

export function raceYearSummary(rows: RaceYearRow[], year: number, today: string): RaceYearSummary {
  const inYear = rows.filter((row) => row.date.startsWith(`${year}-`));
  const payments = inYear.filter(isMoneyRow);
  let paidCents = 0;
  let owedCents = 0;
  // A mailed check is neither paid nor still owed.
  const mailed = payments.some((row) => row.paymentStatus === "mailed");
  for (const row of payments) {
    if (row.amountCents == null) continue;
    if (row.paymentStatus && isPaid(row.paymentStatus)) paidCents += row.amountCents;
    else if (row.paymentStatus !== "mailed") owedCents += row.amountCents;
  }
  const next =
    payments
      .filter((row) => row.date >= today && !(row.paymentStatus && isSettling(row.paymentStatus)))
      .sort((a, b) => a.date.localeCompare(b.date) || a.raceName.localeCompare(b.raceName))[0] ?? null;
  return {
    raceCount: new Set(inYear.map((row) => row.raceId)).size,
    next,
    paidCents,
    owedCents,
    allPaidUp: inYear.length > 0 && owedCents === 0 && next === null && !mailed,
    mailed,
  };
}

export type PayTone = "paid" | "mailed" | "unpaid" | "missed" | "plain";

export function payTone(row: RaceYearRow, today: string): PayTone {
  if (!isMoneyRow(row)) return "plain";
  if (row.paymentStatus && isPaid(row.paymentStatus)) return "paid";
  if (row.paymentStatus === "mailed") return "mailed";
  if (row.date < today) return "missed";
  return "unpaid";
}

export function monthTitle(yearMonth: string): string {
  const [year, month] = yearMonth.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 15, 18)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "America/Denver",
  });
}

export function raceYearMonths(rows: RaceYearRow[], year: number): { key: string; label: string; rows: RaceYearRow[] }[] {
  const ordered = orderTimeline(
    rows.filter((row) => row.date.startsWith(`${year}-`)).map((row) => ({ ...row, on: row.date })),
  );
  const groups: { key: string; label: string; rows: RaceYearRow[] }[] = [];
  for (const row of ordered) {
    const key = row.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (!last || last.key !== key) groups.push({ key, label: monthTitle(key), rows: [row] });
    else last.rows.push(row);
  }
  return groups;
}

export function nominationSortKey(deadlines: DeadlineLike[], today: string): { paidOff: boolean; next: string } {
  const payments = deadlines.filter((item) => (item.eventKind ?? "deadline") === "deadline" && item.paymentStatus !== "not_applicable");
  const unpaid = payments.filter((item) => !isSettling(item.paymentStatus));
  const upcoming = unpaid.map((item) => item.dueOn).filter((day): day is string => !!day && day >= today).sort();
  const any = unpaid.map((item) => item.dueOn).filter((day): day is string => !!day).sort();
  return {
    paidOff: payments.length > 0 && unpaid.length === 0,
    next: upcoming[0] ?? any[0] ?? "9999-99-99",
  };
}

export function sortNominations<T extends NominationLike>(nominations: T[], today: string): T[] {
  return nominations
    .map((nomination, index) => ({ nomination, index, key: nominationSortKey(nomination.deadlines, today) }))
    .sort((a, b) => {
      if (a.key.paidOff !== b.key.paidOff) return a.key.paidOff ? 1 : -1;
      if (a.key.next !== b.key.next) return a.key.next < b.key.next ? -1 : 1;
      return a.index - b.index;
    })
    .map((item) => item.nomination);
}
