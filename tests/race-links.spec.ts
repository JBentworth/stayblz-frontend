import { expect, test, type Page } from "@playwright/test";

const VIDEO = "cJA4RJ5teuw";

async function openBroadcast(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Member", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { raceBroadcastLinks: true, workoutVideos: true, tvAlerts: true } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null, live: [] } });
    if (path === "/api/tv/playback") return route.fulfill({ status: 409, json: { code: "off_air" } });
    if (path === "/api/tv/replays") return route.fulfill({ status: 404, json: {} });
    if (path === "/api/tv/rows") return route.fulfill({ json: { rows: [] } });
    if (path === "/api/tv/youtube") {
      return route.fulfill({
        json: {
          channels: [{ id: "UCzU39Vjjyv2", name: "Los Alamitos", track: "Los Alamitos", breed: "Quarter Horse" }],
          videos: [{
            id: VIDEO,
            channelId: "UCzU39Vjjyv2",
            title: "Los Alamitos Race 4",
            kind: "card",
            heading: "Los Alamitos",
            publishedAt: "2026-12-12T04:00:00.000Z",
            raceDay: "2026-12-12",
            races: 2,
            description: "The card.",
            views: 10,
            durationSec: 600,
          }],
        },
      });
    }
    if (path === "/api/tv/races") {
      return route.fulfill({
        json: {
          videoId: VIDEO,
          races: [
            { id: "r1", number: 4, postTime: "6:10 PM", breed: "Quarter Horse", distance: "350 yards", startSec: 120, confidence: "medium", label: "Approx", runners: [{ program: "1", horse: "Jess Good Candy", suggested: true }] },
            { id: "r2", number: 5, postTime: "6:32 PM", breed: "Quarter Horse", distance: "400 yards", startSec: 900, confidence: "high", label: null, runners: [] },
          ],
        },
      });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<html></html>" }));
  await page.goto(`/tv?watch=${VIDEO}`);
}

test("a broadcast lists its races and a jump keeps the start time in the link", async ({ page }) => {
  await openBroadcast(page);
  await expect(page.getByRole("button", { name: "Races · 2" })).toBeVisible();
  await page.getByRole("button", { name: "Races · 2" }).click();
  const sheet = page.getByRole("dialog", { name: "Races · 2" });
  await expect(sheet.getByText("Approx")).toBeVisible();
  await expect(sheet.getByText("Suggested match · Not verified")).toBeVisible();
  await expect(sheet.getByText(/odds/i)).toHaveCount(0);
  await sheet.getByRole("button", { name: /Race 4/ }).click();
  await expect(page).toHaveURL(new RegExp(`watch=${VIDEO}`));
  await expect(page).toHaveURL(/t=120/);
  await expect(page.locator(".tv-embed")).toHaveAttribute("src", /start=120/);
  await expect(page.getByRole("link", { name: "Open on YouTube" })).toHaveAttribute("href", /t=120/);
  await page.getByRole("button", { name: "Races · 2" }).click();
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.getByRole("dialog", { name: "Races · 2" }).screenshot({ path: `/opt/cursor/artifacts/tv-races-${width}.png` });
  }
});
