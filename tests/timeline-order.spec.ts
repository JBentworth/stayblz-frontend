import { expect, test } from "@playwright/test";
import { orderTimeline, timelineWithToday, type EventKind } from "../src/nominations/format";

function step(id: string, kind: EventKind, on: string | null) {
  return { id, kind, on };
}

test("timeline steps sort by date, then type, with Today between past and future", () => {
  const steps = [
    step("pay", "deadline", "2026-12-17"),
    step("entry", "entry_box", "2026-12-15"),
    step("open", "deadline", "2026-12-01"),
    step("final", "final", "2026-12-28"),
    step("trial", "trial", "2026-12-28"),
  ];
  expect(orderTimeline(steps).map((item) => item.id)).toEqual(["open", "entry", "pay", "trial", "final"]);
  const rows = timelineWithToday(steps, "2026-12-15");
  expect(rows.map((row) => (row.marker === "today" ? "today" : row.step.id))).toEqual([
    "open",
    "today",
    "entry",
    "pay",
    "trial",
    "final",
  ]);
});
