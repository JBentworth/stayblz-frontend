import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

const overview = {
  today: "2026-12-25",
  building: false,
  updatedAt: "2026-12-25T18:00:00Z",
  coverage: { from: "2026-11-25", to: "2026-12-27" },
  tracks: [{ slug: "aqueduct", name: "Aqueduct", country: "us", codes: ["gallops"] }],
  counts: { meetingsToday: 1, racesToday: 1, resultsToday: 0, stakesAhead: 1 },
  upcoming: [
    {
      date: "2026-12-25",
      code: "gallops",
      timezone: "America/New_York",
      country: "us",
      track: "Aqueduct",
      slug: "aqueduct",
      raceNumber: 5,
      raceName: "Autumn Mile",
      raceClass: "Stakes",
      distance: "1609m",
      startTime: "2026-12-25T20:00:00Z",
      runners: 8,
      stakes: true,
    },
  ],
  results: [],
  stakes: { upcoming: [], results: [] },
  leaders: { horses: [], jockeys: [], trainers: [] },
  inForm: [],
};

async function signedIn(page: Page, hold: { secondary?: Promise<void> } = {}) {
  const hits: string[] = [];
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.account-owner", user.id);
  }, member);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    hits.push(path);
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({ nominationsCalendar: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/overview") return json(overview);
    if (path === "/api/my-racing/race-watch") return json({ horses: [], building: false, updatedAt: null });
    if (path === "/api/dashboard/growth") return json({ items: [], steps: [], dismissed: true });
    if (
      hold.secondary &&
      (path === "/api/nominations/my-schedule" ||
        path === "/api/claim-game/watchlist" ||
        path === "/api/claim-game/picks" ||
        path === "/api/public/racing-overview" ||
        path === "/api/racing/published/workouts" ||
        path === "/api/my-racing/summary")
    ) {
      await hold.secondary;
    }
    if (path === "/api/public/racing-overview") {
      return json({
        sections: { racecards: [], results: [], workouts: [], horses: [], jockeys: [], trainers: [], stakes: [], notes: [] },
        fetchedAt: "2026-12-25T18:00:00Z",
      });
    }
    if (path === "/api/nominations/my-schedule") return json({ items: [] });
    if (path === "/api/claim-game/status") return json({ available: true, hasAccess: false, complimentary: false });
    if (path === "/api/claim-game/picks") return json({ picks: [] });
    if (path === "/api/claim-game/watchlist") return json({ watchlist: [] });
    if (path === "/api/racing/published/workouts") return json({ records: [] });
    if (path === "/api/my-racing/summary") return json({ following: 0, notes: 0, conversations: 0 });
    if (path === "/api/ai/status") return json({ available: false });
    return json({});
  });
  return hits;
}

test("dashboard above-the-fold race cards appear while secondary widgets are still waiting", async ({ page }) => {
  let release!: () => void;
  const secondary = new Promise<void>((resolve) => {
    release = resolve;
  });
  await signedIn(page, { secondary });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".gd-stage")).toContainText("Autumn Mile");
  await expect(page.locator("#racing-desk")).toContainText("Autumn Mile");
  release();
});

test("returning to dashboard reuses the last race overview without a blank loading flash", async ({ page }) => {
  await signedIn(page);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".gd-stage")).toContainText("Autumn Mile", { timeout: 15_000 });
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Stayblz Chat", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Stayblz Chat", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page.locator(".gd-stage")).toContainText("Autumn Mile");
  await expect(page.getByText("Loading race data…")).toHaveCount(0);
  await expect(page.getByText("Loading US & Canada race data…")).toHaveCount(0);
});
