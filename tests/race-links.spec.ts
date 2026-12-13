import { expect, test, type Page } from "@playwright/test";

const VIDEO = "cJA4RJ5teuw";

async function openBroadcast(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ json: { user: { id: "11111111-1111-4111-8111-111111111111", username: "member", displayName: "Member", role: "member" } } });
    if (path === "/api/tv/alerts/mine") return route.fulfill({ json: { enabled: true, alerts: [] } });
    if (path === "/api/tv/alerts" && route.request().method() === "POST") return route.fulfill({ json: { alert: { id: "a1", ...(route.request().postDataJSON() as object) } } });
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

test("a broadcast lists its races inside the player and a jump keeps the start time", async ({ page }) => {
  test.setTimeout(60_000);
  const widths = [390, 768, 1280, 1440] as const;
  await openBroadcast(page);
  await expect(page.getByRole("button", { name: "Races · 2" })).toBeVisible();
  for (const width of widths) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.screenshot({ path: `/opt/cursor/artifacts/tv-races-closed-${width}.png` });
  }
  await page.getByRole("button", { name: "Races · 2" }).click();
  const sheet = page.getByRole("dialog", { name: "Races · 2" });
  await expect(sheet.getByText("Approx")).toBeVisible();
  await expect(sheet.getByText(/odds/i)).toHaveCount(0);
  const header = await page.locator(".gx-header, header").first().boundingBox();
  const dock = await sheet.boundingBox();
  if (header && dock) expect(dock.y).toBeGreaterThan(header.y + header.height - 4);
  for (const width of widths) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.screenshot({ path: `/opt/cursor/artifacts/tv-races-open-${width}.png` });
  }
  await sheet.getByRole("button", { name: /Race 4/ }).click();
  await expect(sheet.getByText("Suggested match · Not verified")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Watch this race" })).toBeVisible();
  await sheet.getByRole("button", { name: /Jess Good Candy/ }).click();
  await expect(sheet.getByRole("button", { name: "Alerts on" })).toBeVisible();
  for (const width of widths) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.screenshot({ path: `/opt/cursor/artifacts/tv-races-row-${width}.png` });
    await page.screenshot({ path: `/opt/cursor/artifacts/tv-races-alert-${width}.png` });
  }
  await sheet.getByRole("button", { name: "Watch this race", exact: true }).click();
  await expect(page).toHaveURL(/t=120/);
  await expect(page.getByText("Los Alamitos · Race 4 · Approx start").first()).toBeVisible();
  await expect(page.locator(".tv-embed")).toHaveAttribute("src", /start=120/);
  await expect(page.getByRole("link", { name: "Open on YouTube" })).toHaveAttribute("href", /t=120/);
  for (const width of widths) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.screenshot({ path: `/opt/cursor/artifacts/tv-races-playing-${width}.png` });
  }
});
