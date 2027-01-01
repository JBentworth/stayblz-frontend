/** Signed-in startup keeps the request budget: one session check, route data first, badges later. */
import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
};

const upcomingStart = new Date(Date.now() + 3_600_000);
const upcomingDay = upcomingStart.toISOString().slice(0, 10);
const overview = {
  today: upcomingDay,
  building: false,
  updatedAt: upcomingStart.toISOString(),
  coverage: { from: upcomingDay, to: upcomingDay },
  tracks: [{ slug: "gulfstream-park", name: "Gulfstream Park", country: "us", codes: ["gallops"] }],
  counts: { meetingsToday: 1, racesToday: 1, resultsToday: 0, stakesAhead: 0 },
  upcoming: [
    {
      date: upcomingDay,
      code: "gallops",
      timezone: "America/New_York",
      country: "us",
      track: "Gulfstream Park",
      slug: "gulfstream-park",
      raceNumber: 4,
      raceName: "Gulfstream Allowance",
      raceClass: "Allowance",
      distance: "1600m",
      startTime: upcomingStart.toISOString(),
      runners: 8,
      stakes: false,
    },
  ],
  results: [],
  stakes: { upcoming: [], results: [] },
  leaders: { horses: [], jockeys: [], trainers: [] },
  inForm: [],
};

const BADGE_PATHS = ["/api/updates", "/api/messages/unread", "/api/notifications/settings", "/api/tv/status"];

async function signedInDashboard(page: Page) {
  const hits: { path: string; at: number }[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!url.pathname.startsWith("/api/")) return;
    hits.push({ path: url.pathname, at: Date.now() });
  });
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.account-owner", user.id);
  }, member);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/overview") return json(overview);
    if (path === "/api/my-racing/race-watch") return json({ horses: [], building: false, updatedAt: null });
    if (path === "/api/dashboard/growth") return json({ items: [], steps: [], dismissed: true });
    if (path === "/api/health") return json({ ok: true });
    if (path.startsWith("/api/updates")) return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path.startsWith("/api/messages/unread")) return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/claim-game/status") return json({ available: true, hasAccess: false, complimentary: false });
    if (path === "/api/ai/status") return json({ available: false });
    return json({});
  });
  return hits;
}

test("signed-in dashboard starts route reads before shell badge traffic", async ({ page }) => {
  const hits = await signedInDashboard(page);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(".gd-stage")).toContainText("Gulfstream Allowance");

  const sessionHits = hits.filter((hit) => hit.path === "/api/auth/session");
  expect(sessionHits.length).toBeGreaterThan(0);
  expect(sessionHits.length).toBeLessThanOrEqual(2);

  const overviewHit = hits.find((hit) => hit.path === "/api/stayblz-data/formfav/overview");
  expect(overviewHit, "dashboard overview should start on signed-in load").toBeTruthy();
  expect(hits.some((hit) => hit.path === "/api/stayblz-data/formfav/status")).toBe(true);
  expect(hits.some((hit) => hit.path === "/api/my-racing/race-watch")).toBe(true);

  const firstApi = hits[0];
  expect(firstApi).toBeTruthy();
  const firstBurst = hits.filter((hit) => hit.at <= firstApi!.at + 800);
  expect(
    firstBurst.filter((hit) => BADGE_PATHS.includes(hit.path)),
    "shell badge reads must stay out of the first signed-in burst",
  ).toEqual([]);
  // Cap the first burst so a request storm fails. A warm runner may start the dashboard reads in this window.
  expect(new Set(firstBurst.map((hit) => hit.path)).size).toBeLessThanOrEqual(24);

  await expect.poll(() => hits.some((hit) => BADGE_PATHS.includes(hit.path)), { timeout: 8_000 }).toBe(true);
});

