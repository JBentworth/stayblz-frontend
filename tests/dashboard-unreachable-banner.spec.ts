import { expect, test, type Page, type Route } from "@playwright/test";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
  profile: { firstName: "Racing", lastName: "Member", racingRole: "owner" },
};

const overview = {
  today: "2026-12-25",
  building: false,
  updatedAt: "2026-12-25T12:00:00Z",
  coverage: { from: "2026-11-25", to: "2026-12-27" },
  tracks: [],
  counts: { meetingsToday: 0, racesToday: 0, resultsToday: 0, stakesAhead: 0 },
  upcoming: [],
  results: [],
  stakes: { upcoming: [], results: [] },
  leaders: { horses: [], jockeys: [], trainers: [] },
  inForm: [],
};

type Health = "ok" | "down";
type Watch = "ok" | "hang" | "502" | "network";

async function mockDashboard(
  page: Page,
  opts: { health: Health | (() => Health); watch: Watch | (() => Watch); apiUp?: boolean | (() => boolean) },
) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    const health = typeof opts.health === "function" ? opts.health() : opts.health;
    const watch = typeof opts.watch === "function" ? opts.watch() : opts.watch;
    const apiUp = opts.apiUp === undefined ? true : typeof opts.apiUp === "function" ? opts.apiUp() : opts.apiUp;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/health")
      return health === "ok" ? json({ ok: true }) : route.fulfill({ status: 502, contentType: "text/plain", body: "Bad gateway" });
    if (!apiUp && path !== "/api/auth/me" && path !== "/api/auth/session" && path !== "/api/auth/refresh")
      return route.fulfill({ status: 502, contentType: "text/plain", body: "Bad gateway" });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/features") return json({ uxPolish1222: true });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/overview") return json(overview);
    if (path === "/api/my-racing/race-watch") {
      if (watch === "hang") {
        await new Promise(() => undefined);
        return;
      }
      if (watch === "502") return route.fulfill({ status: 502, contentType: "text/plain", body: "Bad gateway" });
      if (watch === "network") return route.abort("internetdisconnected");
      return json({ horses: [], building: false, updatedAt: null });
    }
    if (path === "/api/my-racing/summary") return json({ following: 0, notes: 0, conversations: 0 });
    if (path === "/api/public/racing-overview") return json({ sections: { notes: [] }, fetchedAt: "2026-12-25T06:00:00Z" });
    if (path === "/api/ai/status") return json({ available: false });
    if (path === "/api/claim-game/status") return json({ available: false });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/dashboard/growth")
      return json({
        checklist: { completed: 0, total: 6, steps: [] },
        visit: null,
        invite: null,
      });
    return json({});
  });
}

const notice = (page: Page) => page.getByRole("status", { name: "Connection status" });

test("an 8s race-watch timeout does not show Can't reach Stayblz", async ({ page }) => {
  test.setTimeout(30_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await mockDashboard(page, { health: "ok", watch: "hang" });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
  await expect(page.locator("#your-horses")).toContainText("Stayblz is taking too long to answer", { timeout: 15_000 });
  await expect(page.locator("#your-horses").getByRole("button", { name: "Try again" })).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(notice(page)).toHaveCount(0);
});

test("a single race-watch 502 does not show Can't reach Stayblz when /api/health is ok", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockDashboard(page, { health: "ok", watch: "502" });
  await page.goto("/dashboard");
  await expect(page.locator("#your-horses")).toContainText("isn't answering right now");
  await page.waitForTimeout(1200);
  await expect(notice(page)).toHaveCount(0);
});

test("a single race-watch network error does not show Can't reach Stayblz when /api/health is ok", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockDashboard(page, { health: "ok", watch: "network" });
  await page.goto("/dashboard");
  await expect(page.locator("#your-horses")).toContainText("can't reach Stayblz right now");
  await page.waitForTimeout(1200);
  await expect(notice(page)).toHaveCount(0);
});

test("a race-watch 502 shows Can't reach Stayblz when /api/health also fails, then clears on recovery", async ({ page }) => {
  const server = { health: "down" as Health, watch: "502" as Watch, apiUp: false };
  await page.setViewportSize({ width: 390, height: 844 });
  await mockDashboard(page, {
    health: () => server.health,
    watch: () => server.watch,
    apiUp: () => server.apiUp,
  });
  await page.goto("/dashboard");
  await expect(notice(page)).toContainText("Can't reach Stayblz", { timeout: 10_000 });
  await expect(notice(page).getByRole("button", { name: "Try now" })).toBeVisible();
  const headerBox = await page.locator(".gx-header").boundingBox();
  const noticeBox = await notice(page).boundingBox();
  const overview = page.getByRole("heading", { name: "Overview." });
  await expect(overview).toBeVisible();
  const overviewBox = await overview.boundingBox();
  expect(headerBox && noticeBox && overviewBox).toBeTruthy();
  expect(noticeBox!.y, "connection pill stays below the header").toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height - 1);
  const tabBox = await page.locator(".gx-tabbar").boundingBox();
  expect(tabBox).toBeTruthy();
  expect(noticeBox!.y + noticeBox!.height, "connection pill sits above the tab bar").toBeLessThanOrEqual(tabBox!.y + 1);
  expect(noticeBox!.y, "connection pill stays below Overview").toBeGreaterThanOrEqual(overviewBox!.y);
  await notice(page).getByRole("button", { name: "Try now" }).click();
  await expect(notice(page)).toContainText("Can't reach Stayblz");
  // "Back online" is only for outages people could notice (4 s or more).
  await page.waitForTimeout(4200);
  server.health = "ok";
  server.watch = "ok";
  server.apiUp = true;
  await notice(page).getByRole("button", { name: "Try now" }).click();
  await expect(notice(page)).toContainText("Back online");
  await expect(notice(page)).toHaveCount(0, { timeout: 8000 });
});
