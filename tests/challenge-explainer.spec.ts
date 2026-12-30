import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const ARTIFACTS = "/opt/cursor/artifacts";
const VIDEO_PATH = "/media/stayblz-racing-challenge-explainer.mp4";
const POSTER_PATH = "/media/stayblz-racing-challenge-poster.jpg";
const TITLE = "How the Stayblz Racing Challenge works (60s)";

const member = {
  id: "fee2bc5f-3d44-4e28-a92f-635c3e97876a",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

async function signIn(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((nextTheme) => localStorage.setItem("stayblz.theme", nextTheme), theme);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
}

async function expectHostedMedia(page: Page) {
  const video = await page.request.get(VIDEO_PATH);
  expect(video.ok()).toBeTruthy();
  expect(video.headers()["content-type"] ?? "").toMatch(/video\/mp4|application\/octet-stream/);
  const ranged = await page.request.get(VIDEO_PATH, { headers: { Range: "bytes=0-1" } });
  expect([200, 206]).toContain(ranged.status());
  const poster = await page.request.get(POSTER_PATH);
  expect(poster.ok()).toBeTruthy();
  expect(poster.headers()["content-type"] ?? "").toMatch(/image\/jpeg/);
}

async function expectV2ChallengeHero(page: Page) {
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByText("Bonus Pool", { exact: true })).toBeVisible();
  await expect(page.getByText("80% Bonus Pool · 20% Admin Reserve")).toBeVisible();
  await expect(page.getByText("80% Owner · 10% Breeder · 10% Stallion Farm")).toBeVisible();
  await expect(page.getByLabel("Founding 50 Wave 42 / 50 Founding Slots Claimed").first()).toBeVisible();
  await expect(page.getByRole("tab", { name: "Quarter Horses" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Thoroughbreds" })).toBeVisible();
  await expect(page.getByLabel("Slot Wave and Renewal-Savings")).toBeVisible();
}

async function openExplainer(page: Page) {
  const card = page.getByRole("region", { name: TITLE });
  await expect(card).toBeVisible();
  await expectV2ChallengeHero(page);
  await card.getByRole("button", { name: TITLE }).click();
  const player = card.locator("video");
  await expect(player).toBeVisible();
  await expect(player).toHaveAttribute("src", VIDEO_PATH);
  await expect(player).toHaveAttribute("poster", POSTER_PATH);
  await expect(player).toHaveAttribute("controls", "");
  await expect(player).toHaveAttribute("playsinline", "");
  await expect(player).toHaveAttribute("preload", "metadata");
  return { card, player };
}

test("challenge explainer card hosts the native video on desktop and mobile", async ({ page }) => {
  await mkdir(ARTIFACTS, { recursive: true });
  await signIn(page, "light");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expectHostedMedia(page);

  const desktop = await openExplainer(page);
  await desktop.card.getByRole("button", { name: "Close video" }).click();
  await expect(desktop.card.getByRole("button", { name: TITLE })).toBeVisible();
  await expect(desktop.card.locator("video")).toHaveCount(0);
  await desktop.card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: `${ARTIFACTS}/challenge_explainer_card_light_1280.png`, animations: "disabled" });
  await desktop.card.getByRole("button", { name: TITLE }).click();
  await expect(desktop.card.locator("video")).toBeVisible();
  await desktop.card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: `${ARTIFACTS}/challenge_explainer_player_light_1280.png`, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/challenge");
  const mobile = await openExplainer(page);
  await expect(page.locator(".sq-pool-value").first()).toBeVisible();
  await mobile.card.getByRole("button", { name: "Close video" }).click();
  await expect(mobile.card.getByRole("button", { name: TITLE })).toBeVisible();
  await mobile.card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: `${ARTIFACTS}/challenge_explainer_card_light_390.png`, animations: "disabled" });
  await mobile.card.getByRole("button", { name: TITLE }).click();
  await expect(mobile.card.locator("video")).toBeVisible();
  await mobile.card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: `${ARTIFACTS}/challenge_explainer_player_light_390.png`, animations: "disabled" });
});

test("challenge explainer player stays usable in dark mode", async ({ page }) => {
  await signIn(page, "dark");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await openExplainer(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
