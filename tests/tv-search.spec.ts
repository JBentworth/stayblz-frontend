import { expect, test, type Page } from "@playwright/test";

const HORSE = "22222222-2222-4222-8222-222222222222";
const widths = [390, 768, 1280, 1440] as const;

const suggest = {
  live: [{ title: "Race 4", track: "Los Alamitos", channelName: "Los Alamitos" }],
  trending: [{ horseId: HORSE, name: "Jess Good Candy", breed: "Quarter Horse", clipCount: 6, showCount: true }],
  tracks: [{ track: "Los Alamitos", clipCount: 12, showCount: true }],
};

const grouped = {
  live: [{ title: "Race 4", track: "Los Alamitos", channelName: "Los Alamitos" }],
  horses: [
    { horseId: HORSE, name: "Jess Good Candy", breed: "Quarter Horse", clipCount: 6, showCount: true },
    { horseId: "h2", name: "Quiet Filly", breed: "Quarter Horse", clipCount: 0, showCount: false },
  ],
  workouts: [{ id: "w1", horseName: "Jess Good Candy", title: "Work", track: "Los Alamitos", date: new Date().toISOString() }],
  sales: [{ id: "s1", title: "Heritage Place", track: "Los Alamitos" }],
  replays: [
    { id: "r1", title: "Race 4", horseName: "Jess Good Candy", track: "Los Alamitos" },
    { id: "r2", title: "Race 5", horseName: "Quiet Filly", track: "Los Alamitos" },
    { id: "r3", title: "Race 6", horseName: "One Clip", track: "Los Alamitos" },
  ],
};

function searchBody(query: string) {
  if (query === "zz") return {};
  if (query === "je") return { horses: grouped.horses.slice(0, 1), live: grouped.live };
  if (query === "sale") return { sales: grouped.sales };
  return grouped;
}

async function boot(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.tv-recent", JSON.stringify(["Jess"]));
  });
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "11111111-1111-4111-8111-111111111111", username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { tvSearch: true, workoutVideos: true, tvAlerts: true, registryDocumentCenter: false, registryFilings: false, breedConfirmation: false } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null, live: [] } });
    if (path === "/api/tv/playback") return route.fulfill({ status: 409, json: { code: "off_air" } });
    if (path === "/api/tv/youtube") return route.fulfill({ json: { channels: [], videos: [] } });
    if (path === "/api/tv/replays") return route.fulfill({ status: 404, json: {} });
    if (path === "/api/tv/rows") return route.fulfill({ json: { rows: [] } });
    if (path === "/api/tv/alerts/mine") return route.fulfill({ json: { enabled: true, alerts: [] } });
    if (path === "/api/tv/alerts" && route.request().method() === "POST") return route.fulfill({ json: { alert: { id: "a1", ...(route.request().postDataJSON() as object) } } });
    if (path === "/api/tv/search/suggest") return route.fulfill({ json: suggest });
    if (path === "/api/tv/search") return route.fulfill({ json: searchBody(url.searchParams.get("q") ?? "") });
    if (path === `/api/community/horses/${HORSE}`) {
      return route.fulfill({ json: { horse: {
        id: HORSE, name: "Jess Good Candy", breed: "Quarter Horse", sex: "mare", color: "Sorrel", foaledYear: 2019,
        sire: "Jess", dam: "Candy", status: "racing", description: "", mine: false, owned: false, registryDocumented: false,
        registrationNumber: "", ownershipStatus: "unverified", images: [], records: [],
        stats: { starts: 4, wins: 1, places: 1, shows: 0, earningsCents: null, lastRace: null },
        owner: { id: "11111111-1111-4111-8111-111111111111", name: "Jason", headline: "Owner", isFollowing: false, me: false },
      } } });
    }
    if (path.startsWith(`/api/community/horses/${HORSE}/posts`)) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/horses/${HORSE}/workouts`) {
      return route.fulfill({ json: { workouts: [{ id: "w1", title: "Morning work", horseName: "Jess Good Candy", horseId: HORSE, track: "Los Alamitos", date: "2026-12-12", posterUrl: "", time: "21.4" }] } });
    }
    return route.fulfill({ status: 404, json: {} });
  });
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `/opt/cursor/artifacts/${name}.png` });
}

test("TV search floats above the page and covers the result states", async ({ page }) => {
  test.setTimeout(90_000);
  await boot(page);
  for (const width of widths) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/tv");
    const box = page.getByRole("searchbox", { name: "Search horses, tracks, sales, and shows" });
    await box.click();
    const sheet = page.locator(".tvg-search-sheet");
    await expect(sheet.getByRole("heading", { name: "Recent" })).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Trending" })).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Tracks" })).toBeVisible();
    await expect(sheet.evaluate((node) => node.parentElement?.tagName)).resolves.toBe("BODY");
    await shot(page, `tv-search-idle-${width}`);

    await box.fill("je");
    await expect(sheet.getByRole("heading", { name: "Horses" })).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Live", exact: true })).toBeVisible();
    await shot(page, `tv-search-type-${width}`);

    await box.fill("jess");
    await expect(sheet.getByRole("heading", { name: "Live", exact: true })).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Workouts" })).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Sales" })).toBeVisible();
    await expect(sheet.getByRole("heading", { name: /Replays/ })).toBeVisible();
    await expect(sheet.locator("a", { hasText: "Jess Good Candy" })).toContainText("6 clips");
    await expect(sheet.getByRole("button", { name: /Quiet Filly/ })).toBeVisible();
    await sheet.getByRole("heading", { name: /Replays/ }).scrollIntoViewIfNeeded();
    await shot(page, `tv-search-replays-${width}`);
    await sheet.evaluate((node) => { node.scrollTop = 0; });
    await shot(page, `tv-search-grouped-${width}`);

    await box.fill("sale");
    await expect(sheet.getByRole("heading", { name: "Sales" })).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Horses" })).toHaveCount(0);
    await expect(sheet.getByRole("heading", { name: "Replays" })).toHaveCount(0);
    await shot(page, `tv-search-sparse-${width}`);

    await box.fill("jess");
    await sheet.getByRole("button", { name: "Today", exact: true }).evaluate((el: HTMLButtonElement) => el.click());
    await expect(sheet.getByRole("button", { name: "Today", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(sheet.getByRole("button", { name: /Clear filters/ })).toBeVisible();
    await shot(page, `tv-search-chips-${width}`);

    await box.fill("zz");
    await expect(sheet.getByText("Nothing matches zz.")).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "Similar horses" })).toBeVisible();
    await expect(sheet.getByRole("heading", { name: "What's live" })).toBeVisible();
    await shot(page, `tv-search-none-${width}`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tv");
  await page.getByRole("searchbox").click();
  await page.getByRole("searchbox").fill("jess");
  await page.locator(".tvg-search-sheet").locator("a", { hasText: "Jess Good Candy" }).click();
  await expect(page).toHaveURL(new RegExp(`/community/horses/${HORSE}`));
  await expect(page.getByRole("heading", { name: "Workouts" })).toBeVisible();
  await page.locator(".wk-horse").getByRole("button", { name: /new video/ }).click();
  await expect(page.getByRole("button", { name: "Alerts on" })).toBeVisible();
  for (const width of widths) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await shot(page, `tv-search-horse-${width}`);
  }
});
