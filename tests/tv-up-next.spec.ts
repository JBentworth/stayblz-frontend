import { test, expect, type Page } from "@playwright/test";

// SB-087: the /tv "Up next" card said "Starting soon" for NYRA Talking Horses at 8:20 AM MST
// when it was about 2:04 AM MST, more than 6 hours before the start.
const NYRA = "UCnyraTalkingHorses00001";
const START = "2026-12-27T15:20:00Z"; // Sun, Dec 27, 8:20 AM MST
const upcoming = { channelId: NYRA, channelName: "NYRA", title: "Talking Horses - Sunday December 27, 2026", startsAt: START };

async function mockTv(page: Page, status: object) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: "sb087-user", username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { tvAlerts: true } });
    if (path === "/api/tv/alerts/mine") return route.fulfill({ json: { enabled: true, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: status });
    if (path === "/api/tv/youtube") return route.fulfill({ json: { channels: [], videos: [] } });
    if (path === "/api/tv/replays") return route.fulfill({ json: { replays: [] } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<html></html>" }));
}

const upNext = (page: Page) => page.locator('section[aria-labelledby="tvg-soon-title"]');

for (const width of [1280, 500]) {
  test(`SB-087 ${width}px: 2:04 AM MST for an 8:20 AM MST start is Later today`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.setFixedTime(new Date("2026-12-27T09:04:00Z"));
    await mockTv(page, { state: "upcoming", title: upcoming.title, startsAt: START, featured: false, live: [], latest: null, upcoming });
    await page.goto("/tv");
    await expect(upNext(page).getByRole("heading", { level: 2 })).toHaveText("Later today");
    await expect(page.getByRole("heading", { name: "Starting soon" })).toHaveCount(0);
    await expect(upNext(page)).toContainText("Talking Horses - Sunday December 27, 2026");
    await expect(upNext(page).locator("time")).toContainText("8:20 AM MST");
  });
}

test("SB-087: 30 minutes before the start is Starting soon", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T14:50:00Z"));
  await mockTv(page, { state: "upcoming", title: upcoming.title, startsAt: START, featured: false, live: [], latest: null, upcoming });
  await page.goto("/tv");
  await expect(upNext(page).getByRole("heading", { level: 2 })).toHaveText("Starting soon");
});

test("SB-087: a start on the next Mountain day is Tomorrow", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-28T05:00:00Z")); // 10:00 PM MST Dec 27
  const next = { ...upcoming, startsAt: "2026-12-28T15:20:00Z" };
  await mockTv(page, { state: "upcoming", title: next.title, startsAt: next.startsAt, featured: false, live: [], latest: null, upcoming: next });
  await page.goto("/tv");
  await expect(upNext(page).getByRole("heading", { level: 2 })).toHaveText("Tomorrow");
});

test("SB-087: live stays Live, and a far next show beside it is not Starting soon", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T09:04:00Z"));
  await mockTv(page, {
    state: "live",
    title: "Los Alamitos Race 4",
    startsAt: null,
    featured: false,
    live: [{ channelId: "UCalamitosLive000000001", channelName: "Los Alamitos", track: "Los Alamitos", videoId: "LIVEvideo01", title: "Los Alamitos Race 4", startedAt: "2026-12-27T08:30:00Z", viewers: 120 }],
    latest: null,
    upcoming,
  });
  await page.goto("/tv");
  await expect(page.locator(".tvg-onscreen")).toHaveText("Live");
  await expect(upNext(page).getByRole("heading", { level: 2 })).toHaveText("Later today");
});

test("SB-087: the latest replay stays a Replay while the next show is hours away", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-27T09:04:00Z"));
  await mockTv(page, {
    state: "off_air",
    title: null,
    startsAt: null,
    featured: false,
    live: [],
    latest: { channelId: "UCalamitosLive000000001", channelName: "Los Alamitos", videoId: "cJA4RJ5teuw", title: "Full card", endedAt: "2026-12-27T02:00:00Z" },
    upcoming,
  });
  await page.goto("/tv");
  await expect(page.locator(".tvg-onscreen")).toContainText("Replay");
  await expect(upNext(page).getByRole("heading", { level: 2 })).toHaveText("Later today");
});
