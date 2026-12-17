import { expect, test } from "@playwright/test";
import { formatMeet } from "../src/nominations/meetDates";

test("confirmed dates, estimates, and missing dates format differently", () => {
  expect(formatMeet(null)).toEqual({ kind: "unknown", title: "2027 dates not announced yet", note: "" });
  expect(formatMeet({ estimated: false, start_date: "2027-05-23", end_date: "2027-08-31" })).toEqual({
    kind: "confirmed",
    title: "Live racing May 23 – Aug 31, 2027",
    note: "",
  });
  expect(formatMeet({ estimated: false, start_date: "2026-11-26", end_date: "2027-03-28" })).toEqual({
    kind: "confirmed",
    title: "Live racing Nov 26, 2026 – Mar 28, 2027",
    note: "",
  });
  expect(
    formatMeet({
      estimated: true,
      basis_years: [2026, 2025],
      start_band: "late",
      start_month: 5,
      end_band: "early",
      end_month: 9,
    }),
  ).toEqual({
    kind: "estimated",
    title: "Estimated late May – early Sep 2027",
    note: "Based on 2025–2026 meets",
  });
  expect(
    formatMeet({
      estimated: true,
      basis_years: [2026],
      start_band: "mid",
      start_month: 6,
      end_band: "mid",
      end_month: 6,
    }).note,
  ).toBe("Based on 2026 meets");
});
