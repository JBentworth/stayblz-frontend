import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const ARTIFACTS = "/opt/cursor/artifacts";
const VIDEO_PATH = "/media/stayblz-racing-challenge-explainer.mp4";
const POSTER_PATH = "/media/stayblz-racing-challenge-poster.jpg";
const TITLE = "How the Stayblz Racing Challenge works (60s)";

const member = {
  id: "member",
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
  const poster = await page.request.get(POSTER_PATH);
  expect(poster.ok()).toBeTruthy();
  expect(poster.headers()["content-type"] ?? "").toMatch(/image\/jpeg/);
}

async function openExplainer(page: Page) {
  const card = page.getByRole("region", { name: TITLE });
  await expect(card).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nationwide year-long challenge" })).toBeVisible();
  await expect(page.getByText("Year-to-date running pool")).toBeVisible();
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
  await expect(page.getByText("70% Quarterly Bonus Pool")).toBeVisible();
  await desktop.card.getByRole("button", { name: "Close video" }).click();
  await expect(desktop.card.getByRole("button", { name: TITLE })).toBeVisible();
  await expect(desktop.card.locator("video")).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  await desktop.card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_explainer_card_light_1280.png`, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/challenge");
  const mobile = await openExplainer(page);
  await expect(page.locator(".sq-pool-value").first()).toBeVisible();
  await mobile.card.getByRole("button", { name: "Close video" }).click();
  await expect(mobile.card.getByRole("button", { name: TITLE })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await mobile.card.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_explainer_card_light_390.png`, animations: "disabled" });
});

test("challenge explainer player stays usable in dark mode", async ({ page }) => {
  await signIn(page, "dark");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await openExplainer(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
