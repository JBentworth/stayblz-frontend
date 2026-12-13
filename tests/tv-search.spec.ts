import { expect, test, type Page } from "@playwright/test";

async function openSearch(page: Page, body: unknown, suggest: unknown) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Member", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { tvSearch: true, workoutVideos: true, tvAlerts: true } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null, live: [] } });
    if (path === "/api/tv/playback") return route.fulfill({ status: 409, json: { code: "off_air" } });
    if (path === "/api/tv/youtube") return route.fulfill({ json: { channels: [], videos: [] } });
    if (path === "/api/tv/replays") return route.fulfill({ status: 404, json: {} });
    if (path === "/api/tv/rows") return route.fulfill({ json: { rows: [] } });
    if (path === "/api/tv/search/suggest") return route.fulfill({ json: suggest });
    if (path === "/api/tv/search") return route.fulfill({ json: body });
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto("/tv");
  await page.getByRole("searchbox", { name: "Search horses, tracks, sales, and shows" }).click();
}

const suggest = {
  live: [{ title: "Race 4", track: "Los Alamitos", channelName: "Los Alamitos" }],
  trending: [{ horseId: "h1", name: "Jess Good Candy", breed: "Quarter Horse", clipCount: 6, showCount: true }],
  tracks: [{ track: "Los Alamitos", clipCount: 12, showCount: true }],
};

test("TV search groups horses, live, and clips, and hides a count under three", async ({ page }) => {
  await openSearch(page, {
    live: [{ title: "Race 4", track: "Los Alamitos" }],
    horses: [
      { horseId: "h1", name: "Jess Good Candy", breed: "Quarter Horse", clipCount: 6, showCount: true },
      { horseId: "h2", name: "Quiet Filly", breed: "Quarter Horse", clipCount: 0, showCount: false },
      { horseId: "h3", name: "One Clip", breed: "Quarter Horse", clipCount: 1, showCount: false },
    ],
    workouts: [{ id: "w1", horseName: "Jess Good Candy", title: "Work", track: "Los Alamitos", date: new Date().toISOString() }],
    replays: [],
    sales: [{ id: "s1", title: "Heritage Place", track: "Oklahoma City" }],
  }, suggest);
  await expect(page.getByRole("heading", { name: "Trending" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Live now" })).toBeVisible();
  await page.getByRole("searchbox").fill("jess");
  const results = page.locator(".tvg-suggest");
  await expect(results.getByRole("heading", { name: "Live", exact: true })).toBeVisible();
  await expect(results.getByRole("heading", { name: "Horses" })).toBeVisible();
  await expect(results.getByRole("heading", { name: "Workouts" })).toBeVisible();
  await expect(results.getByRole("heading", { name: "Sales" })).toBeVisible();
  await expect(results.getByRole("heading", { name: "Replays" })).toHaveCount(0);
  const horse = results.locator("a", { hasText: "Jess Good Candy" });
  await expect(horse).toContainText("6 clips");
  const quiet = results.locator("a", { hasText: "Quiet Filly" });
  await expect(quiet).toContainText("Alert me when Quiet Filly has new video");
  await expect(results.locator("a", { hasText: "One Clip" })).not.toContainText("1 clip");
  await expect(horse).toHaveAttribute("href", "/community/horses/h1");
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.locator(".tvg-suggest").screenshot({ path: `/opt/cursor/artifacts/tv-search-${width}.png` });
  }
});
