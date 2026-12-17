import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { formatMeet } from "../src/nominations/meetDates";
import { purseBasisLine, purseEstimateLine } from "../src/nominations/format";
import { tvHref } from "../src/nominations/trackTv";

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

test("an estimated purse reads as an estimate and names the years", () => {
  expect(purseEstimateLine(45000000)).toBe("Est. purse ~$450,000");
  expect(purseBasisLine([2026, 2024, 2025])).toBe("Based on 2024–2026");
  expect(purseBasisLine([2026])).toBe("Based on 2026");
});

test("a live channel opens the player and a quiet channel opens its replays", () => {
  const keeneland = "UC5OHLkjF6EHBqEwgwG7ip2Q";
  expect(tvHref(keeneland, true)).toBe(`/tv?live=${keeneland}`);
  expect(tvHref(keeneland, false)).toBe(`/tv?tab=replays&yt=${keeneland}`);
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
    if (path === "/api/features") return json({ nominationsCalendar: true, nominationPay: true, nominationsHub: true });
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
          { id: "keeneland", name: "Keeneland", meetWindow: { estimated: false, start_date: "2027-04-02", end_date: "2027-04-23", source_url: "https://www.keeneland.com/racing" }, tv: { channelId: "UC5OHLkjF6EHBqEwgwG7ip2Q", name: "Keeneland" }, official_stream_url: null },
          { id: "churchill-downs", name: "Churchill Downs", meetWindow: { estimated: true, basis_years: [2025, 2026], start_band: "late", start_month: 5, end_band: "early", end_month: 9 }, tv: { channelId: "UCjtpY_CgDJ2GNdRzlXdmiGA", name: "Churchill Downs" }, official_stream_url: "https://www.churchilldowns.com/toteboard/" },
          { id: "sweetwater-downs", name: "Sweetwater Downs", meetWindow: null, tv: null, official_stream_url: null },
        ],
      });
    }
    if (path === "/api/tv/status") {
      return json({ state: "live", live: [{ channelId: "UC5OHLkjF6EHBqEwgwG7ip2Q", channelName: "Keeneland", track: "Keeneland" }] });
    }
    if (path === "/api/nominations/tracks/keeneland") {
      return json({
        id: "keeneland",
        name: "Keeneland",
        city: "Lexington",
        state: "KY",
        meetWindow: { estimated: false, start_date: "2027-04-02", end_date: "2027-04-23" },
        tv: { channelId: "UC5OHLkjF6EHBqEwgwG7ip2Q", name: "Keeneland" },
        official_stream_url: null,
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
  const keenelandWatch = page.locator(".nom-shop-track", { has: page.getByRole("heading", { name: "Keeneland", exact: true }) }).getByRole("link", { name: "Watch on STAYBLZ TV, live now" });
  await expect(keenelandWatch).toBeVisible();
  await expect(keenelandWatch).toHaveAttribute("href", "/tv?live=UC5OHLkjF6EHBqEwgwG7ip2Q");
  await expect(keenelandWatch.locator(".nom-live-dot")).toBeVisible();
  const churchill = page.locator(".nom-shop-track", { has: page.getByRole("heading", { name: "Churchill Downs", exact: true }) });
  await expect(churchill.getByRole("link", { name: "Watch on STAYBLZ TV" })).toHaveAttribute("href", "/tv?tab=replays&yt=UCjtpY_CgDJ2GNdRzlXdmiGA");
  await expect(churchill.getByRole("link", { name: "Official live stream" })).toHaveAttribute("href", "https://www.churchilldowns.com/toteboard/");
  const watchBox = await keenelandWatch.boundingBox();
  expect(watchBox && watchBox.height).toBeGreaterThanOrEqual(44);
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
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/nominations/tracks/keeneland");
  const headerWatch = page.locator(".nom-banner").getByRole("link", { name: "Watch on STAYBLZ TV, live now" });
  await expect(headerWatch).toBeVisible();
  await expect(headerWatch).toHaveAttribute("href", "/tv?live=UC5OHLkjF6EHBqEwgwG7ip2Q");
  await expect(page.locator(".nom-banner").getByText("Live racing Apr 2 – Apr 23, 2027")).toBeVisible();
  await expect(page.locator(".nom-banner").getByRole("link", { name: "Official live stream" })).toHaveCount(0);
  await page.locator(".nom-banner").screenshot({ path: "/opt/cursor/artifacts/track-watch-390.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator(".nom-banner").screenshot({ path: "/opt/cursor/artifacts/track-watch-1280.png" });
});
