import { existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const USER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

async function install(page: Page, options: { admin: boolean; flag: boolean }) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return json({
        user: {
          id: USER,
          username: "owner",
          displayName: options.admin ? "Jason" : "Member",
          role: options.admin ? "admin" : "member",
          emailVerified: true,
          profile: { firstName: "Jason" },
          preferences: { updatesSeenAt: "2099-01-01T00:00:00.000Z", updatesPopup: false },
        },
        passSeconds: 3600,
      });
    }
    if (path === "/api/features") {
      return json({ nominationsCalendar: true, nominationsHub: true, stakesSync: options.flag });
    }
    if (path === "/api/admin/stakes-sync/sources") {
      return json({
        sources: [
          {
            id: "src-1",
            trackSlug: "wyoming-downs",
            url: "https://wydowns.com/wp-content/uploads/2026/02/WYD-2026-Stakes-Nomination.pdf",
            sourceType: "pdf",
            title: "2026 Stakes Nomination",
            active: true,
            lastCheckedAt: "2026-12-15T15:00:00.000Z",
            lastStatus: "ok",
          },
        ],
      });
    }
    if (path === "/api/admin/stakes-sync/proposals") {
      return json({
        proposals: [
          {
            id: "prop-1",
            trackSlug: "wyoming-downs",
            stakesKey: "wyoming-downs-quarter-horse-derby",
            kind: "new",
            name: "Wyoming Downs Quarter Horse Derby",
            lowConfidence: false,
            changes: {
              purseCents: { before: null, after: 3250000 },
              raceDate: { before: null, after: "2026-08-01" },
            },
            excerpt: "400 Yards\nAdded Money: $32,500",
            page: 2,
            sourceUrl: "https://wydowns.com/wp-content/uploads/2026/02/WYD-2026-Stakes-Nomination.pdf",
            sourceTitle: "2026 Stakes Nomination",
          },
        ],
      });
    }
    if (path === "/api/nominations/tracks/churchill-downs") {
      return json({
        track: {
          id: "churchill-downs",
          name: "Churchill Downs",
          city: "Louisville",
          state: "KY",
          surfaces: ["dirt"],
          photo: null,
          nextRaceDays: [],
          website: "https://www.churchilldowns.com/",
          stakes: "https://www.churchilldowns.com/wp-content/uploads/sites/3/2026/09/Fall-Stakes.pdf",
          upcomingStakes: [
            {
              id: "race-1",
              name: "Clark Stakes",
              deadlines: [{ id: "d1", label: "Nomination", dueOn: "2026-12-20" }],
              sourceUrl: "https://www.churchilldowns.com/wp-content/uploads/sites/3/2026/09/Fall-Stakes.pdf",
              sourceLabel: "Churchill Downs stakes book",
            },
          ],
          contacts: [],
          sources: { city: null, state: null, surfaces: null },
          lastVerified: null,
        },
      });
    }
    if (path === "/api/nominations/my-schedule") return json({ items: [] });
    if (path === "/api/nominations/reminders") return json({ prefs: { enabled: true, daysBefore: [14, 7, 1] } });
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/workspaces") return json({ stables: [] });
    return json({});
  });
}

test("stakes sync stays hidden for a member and when the flag is off", async ({ page }) => {
  await install(page, { admin: false, flag: true });
  await page.goto("/nominations/admin/stakes-sync");
  await expect(page.getByRole("heading", { name: "Stakes sync" })).toHaveCount(0);

  await page.unroute("**/api/**");
  await install(page, { admin: true, flag: false });
  await page.goto("/nominations/admin/stakes-sync");
  await expect(page.getByRole("heading", { name: "Stakes sync" })).toHaveCount(0);
});

test("an admin reviews stake changes on a glass page", async ({ page }) => {
  await install(page, { admin: true, flag: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nominations/admin/stakes-sync");
  await expect(page.getByRole("heading", { name: "Stakes sync" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Wyoming Downs Quarter Horse Derby" })).toBeVisible();
  await expect(page.getByText("— → $32,500")).toBeVisible();
  await expect(page.getByRole("link", { name: "2026 Stakes Nomination" })).toBeVisible();
  const approve = page.getByRole("button", { name: "Approve", exact: true });
  await expect(approve).toBeVisible();
  const box = await approve.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  await expect(page.locator("select")).toHaveCount(0);
  await expect(page.locator("input[type=checkbox]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "PDF" })).toHaveAttribute("aria-pressed", "true");
  if (existsSync("/opt/cursor/artifacts")) {
    await page.screenshot({ path: "/opt/cursor/artifacts/stakes-sync-390.png" });
  }
});

test("a published stake credits the track's stakes book", async ({ page }) => {
  await install(page, { admin: true, flag: true });
  await page.goto("/nominations/tracks/churchill-downs");
  await expect(page.getByRole("link", { name: "Source: Churchill Downs stakes book" })).toHaveAttribute(
    "href",
    "https://www.churchilldowns.com/wp-content/uploads/sites/3/2026/09/Fall-Stakes.pdf",
  );
});
