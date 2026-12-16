import { expect, test } from "@playwright/test";
import { assembleRaceYear, raceYearMonths, raceYearSummary, sortNominations, type RaceYearRow } from "../src/nominations/raceYearUtils";
import type { EventKind } from "../src/nominations/format";
import type { PaymentStatus } from "../src/nominations/api";

function row(partial: Partial<RaceYearRow> & Pick<RaceYearRow, "id" | "date" | "raceName" | "kind">): RaceYearRow {
  return {
    raceId: partial.raceId ?? partial.raceName,
    label: partial.label ?? partial.kind,
    amountCents: partial.amountCents ?? null,
    paymentStatus: partial.paymentStatus ?? null,
    payeeName: partial.payeeName ?? "",
    paymentUrl: partial.paymentUrl ?? null,
    howToPay: "",
    deadlineId: partial.deadlineId ?? partial.id,
    ...partial,
  };
}

function payment(id: string, date: string, raceName: string, amountCents: number, paymentStatus: PaymentStatus, kind: EventKind = "deadline"): RaceYearRow {
  return row({ id, date, raceName, kind, amountCents, paymentStatus, payeeName: "Example Association" });
}

const today = "2026-12-15";

test("race year totals ignore other years and not-applicable rows", () => {
  const rows = [
    payment("open", "2026-12-01", "Preview Cup", 10000, "paid"),
    payment("sust", "2026-12-17", "Preview Cup", 25000, "unpaid"),
    payment("missed", "2026-11-02", "Practice Futurity", 5000, "unpaid"),
    payment("next-year", "2027-01-05", "Example Foal Stakes", 9000, "unpaid"),
    payment("skip", "2026-12-10", "Sample Stakes", 8000, "not_applicable"),
    row({ id: "trial", date: "2026-12-20", raceName: "Preview Cup", kind: "trial" }),
    row({ id: "final", date: "2026-12-20", raceName: "Preview Cup", kind: "final" }),
  ];
  const summary = raceYearSummary(rows, 2026, today);
  expect(summary.raceCount).toBe(3);
  expect(summary.paidCents).toBe(10000);
  expect(summary.owedCents).toBe(30000);
  expect(summary.next?.id).toBe("sust");
  expect(summary.allPaidUp).toBe(false);
  expect(raceYearSummary([payment("done", "2026-06-01", "Preview Cup", 100, "confirmed")], 2026, today).allPaidUp).toBe(true);
});

test("season timeline is date order, then type, grouped by month", () => {
  const rows = [
    payment("sust", "2026-12-17", "Preview Cup", 25000, "unpaid"),
    row({ id: "final", date: "2026-12-20", raceName: "Preview Cup", kind: "final" }),
    row({ id: "trial", date: "2026-12-20", raceName: "Preview Cup", kind: "trial" }),
    payment("missed", "2026-11-02", "Practice Futurity", 5000, "unpaid"),
    row({ id: "stakes", date: "2026-12-20", raceName: "Preview Cup", kind: "stakes_day" }),
  ];
  const months = raceYearMonths(rows, 2026);
  expect(months.map((month) => month.key)).toEqual(["2026-11", "2026-12"]);
  expect(months[0].label).toBe("November 2026");
  expect(months[1].rows.map((item) => item.id)).toEqual(["sust", "trial", "final", "stakes"]);
});

test("fully paid races sort after races that still have a payment", () => {
  const today = "2026-12-15";
  const paid = {
    raceId: "paid",
    raceName: "Paid Cup",
    status: "nominated",
    deadlines: [{ id: "p", label: "Sustaining", dueOn: "2026-12-01", amountCents: 100, paymentStatus: "paid" as const }],
  };
  const later = {
    raceId: "later",
    raceName: "Later Cup",
    status: "nominated",
    deadlines: [{ id: "l", label: "Sustaining", dueOn: "2026-12-28", amountCents: 100, paymentStatus: "unpaid" as const }],
  };
  const soon = {
    raceId: "soon",
    raceName: "Soon Cup",
    status: "nominated",
    deadlines: [{ id: "s", label: "Sustaining", dueOn: "2026-12-17", amountCents: 100, paymentStatus: "unpaid" as const }],
  };
  expect(sortNominations([paid, later, soon], today).map((item) => item.raceId)).toEqual(["soon", "later", "paid"]);
  const schedule = [
    { raceId: "soon", raceName: "Soon Cup", deadlineId: "s", label: "Sustaining", eventKind: "deadline" as const, dueOn: "2026-12-17", amountCents: 100, paymentStatus: "unpaid" as const, payeeName: "", paymentUrl: null, howToPay: "" },
    { raceId: "soon", raceName: "Soon Cup", deadlineId: "", label: "Trials", eventKind: "trial" as const, dueOn: "2026-12-20", amountCents: null, paymentStatus: "unpaid" as const, payeeName: "", paymentUrl: null, howToPay: "" },
  ];
  const built = assembleRaceYear(schedule, [soon]);
  expect(built.map((item) => item.kind)).toEqual(["deadline", "trial"]);
});
