import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
  profile: { firstName: "Racing", lastName: "Member", racingRole: "owner" },
};

const buildingOverview = {
  today: "2026-12-24",
  building: true,
  updatedAt: null,
  coverage: { from: "2026-11-24", to: "2026-12-26" },
  tracks: [],
  counts: { meetingsToday: 0, racesToday: 0, resultsToday: 0, stakesAhead: 0 },
  upcoming: [],
  results: [],
  stakes: { upcoming: [], results: [] },
  leaders: { horses: [], jockeys: [], trainers: [] },
  inForm: [],
};

async function mock(page: Page, overview: unknown, watch: unknown) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/features") return json({ uxPolish1222: true });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/overview") return json(overview);
    if (path === "/api/my-racing/race-watch") return json(watch);
    if (path === "/api/public/racing-overview") return json({ sections: { notes: [] }, fetchedAt: "2026-12-24T06:00:00Z" });
    if (path === "/api/ai/status") return json({ available: false });
    if (path === "/api/claim-game/status") return json({ available: false });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    return json({});
  });
}

async function shot(page: Page, name: string) {
  await mkdir(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true, animations: "disabled" });
}

test("dashboard race data times out with Retry, and Overview copy stays consistent", async ({ page }) => {
  test.setTimeout(60_000);
  await page.clock.install();
  await mock(page, buildingOverview, { horses: [], building: true, updatedAt: null });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  await expect(page.getByText("Race data is loading on the server for the first time…")).toBeVisible();
  await expect(page.getByText("No upcoming race is listed yet. Open Entries & Results for every meeting.")).toBeVisible();
  await expect(page.getByText("Today's race cards are still live below.")).toHaveCount(0);
  await expect(page.getByText("No horses are entered yet.")).toBeVisible();

  await page.clock.fastForward(31_000);
  await expect(page.locator(".gd-toolbar").getByText("Race data is taking too long to load.")).toBeVisible();
  await expect(page.locator(".gd-toolbar").getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(page.getByText("Race data is loading on the server for the first time…")).toHaveCount(0);
  await expect(page.locator("#racing-desk")).toContainText("Race data is taking too long to load.");
  await expect(page.locator("#your-horses")).toContainText("Race data is taking too long to load.");
  await shot(page, "dashboard-race-timeout-1280");

  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "dashboard-race-timeout-390");

  await page.unroute("**/api/**");
  await mock(
    page,
    { ...buildingOverview, building: false, upcoming: [], results: [] },
    { horses: [], building: false, updatedAt: null },
  );
  await page.locator(".gd-toolbar").getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("Race data is taking too long to load.")).toHaveCount(0);
  await expect(page.locator(".gd-toolbar")).toContainText("US & Canada race data");
});
