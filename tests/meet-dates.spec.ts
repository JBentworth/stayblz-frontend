import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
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

test("the shop draws a solid pill for confirmed dates and a dashed pill for an estimate", async ({ page }) => {
  const user = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session") {
      return json({
        user: { id: user, username: "owner", displayName: "Example Owner", role: "member", platformRole: "member", emailVerified: true, profile: { firstName: "Example", lastName: "Owner" }, preferences: { updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false } },
        passSeconds: 3600,
      });
    }
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/nominations/filters") return json({ states: [{ state: "KY", count: 2 }], tracks: [], unmapped: [] });
    if (path === "/api/nominations/races") {
      return json({
        races: [
          {
            id: "keeneland-futurity",
            name: "2027 Keeneland Futurity",
            year: 2027,
            state: "KY",
            eligibility: { breed: "thoroughbred", sexes: [], ageMin: 2, ageMax: 2 },
            track: { id: "keeneland", name: "Keeneland", slug: "keeneland", state: "KY" },
            nextDeadline: { id: "k1", kind: "original_nomination", label: "Nomination", dueOn: "2027-01-10", amountCents: 50000 },
            deadlines: [{ id: "k1", kind: "original_nomination", label: "Nomination", dueOn: "2027-01-10", amountCents: 50000 }],
          },
          {
            id: "churchill-futurity",
            name: "2027 Churchill Downs Futurity",
            year: 2027,
            state: "KY",
            eligibility: { breed: "thoroughbred", sexes: [], ageMin: 2, ageMax: 2 },
            track: { id: "churchill-downs", name: "Churchill Downs", slug: "churchill-downs", state: "KY" },
            nextDeadline: { id: "c1", kind: "original_nomination", label: "Nomination", dueOn: "2027-01-15", amountCents: 40000 },
            deadlines: [{ id: "c1", kind: "original_nomination", label: "Nomination", dueOn: "2027-01-15", amountCents: 40000 }],
          },
        ],
        total: 2,
      });
    }
    if (path === "/api/nominations/my-schedule") return json({ schedule: [] });
    if (path === "/api/nominations/upcoming-payments") return json({ payments: [], totalCents: 0, hiddenAmounts: 0 });
    if (path === "/api/nominations/track-meets") {
      return json({
        tracks: [
          { id: "keeneland", name: "Keeneland", meetWindow: { estimated: false, start_date: "2027-04-02", end_date: "2027-04-23", source_url: "https://www.keeneland.com/racing" } },
          { id: "churchill-downs", name: "Churchill Downs", meetWindow: { estimated: true, basis_years: [2025, 2026], start_band: "late", start_month: 5, end_band: "early", end_month: 9 } },
        ],
      });
    }
    return json({});
  });
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/nominations?tab=shop&breed=thoroughbred&state=KY");
  const confirmed = page.locator(".nom-meet-pill", { hasText: "Live racing Apr 2 – Apr 23, 2027" });
  const estimated = page.locator(".nom-meet-pill.is-estimate", { hasText: "Estimated late May – early Sep 2027" });
  await expect(confirmed).toBeVisible();
  await expect(confirmed).not.toHaveClass(/is-estimate/);
  await expect(estimated).toBeVisible();
  await expect(estimated.locator("small")).toHaveText("Based on 2025–2026 meets");
  const confirmedStyle = await confirmed.evaluate((node) => getComputedStyle(node).borderStyle);
  const estimatedStyle = await estimated.evaluate((node) => getComputedStyle(node).borderStyle);
  expect(confirmedStyle).not.toBe("dashed");
  expect(estimatedStyle).toBe("dashed");
  const clipped = await page.locator(".nom-stakes").evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(clipped).toBeLessThanOrEqual(1);
  await page.addStyleTag({ content: ".gx-tabbar { display: none !important; }" });
  await page.locator(".nom-stakes").screenshot({ path: "/opt/cursor/artifacts/meet-pills-390.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator(".nom-stakes").screenshot({ path: "/opt/cursor/artifacts/meet-pills-1280.png" });
});
