import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { stampServiceWorkerVersion } from "../src/swVersion";

const sourceWorker = readFileSync("public/sw.js", "utf8");
const runningBuild = "ae5ecdf";
const newerWorker = stampServiceWorkerVersion(sourceWorker, "bbbbbbb");
const sameWorker = stampServiceWorkerVersion(sourceWorker, runningBuild);

async function openWatchedPage(
  page: Page,
  worker: { status?: number; body?: string },
  options: { settleMs?: number; intervalMs?: number } = {},
) {
  await page.addInitScript(
    ({ runningBuild, settleMs, intervalMs }) => {
      (window as Window & { __STAYBLZ_UPDATE_WATCH__?: unknown }).__STAYBLZ_UPDATE_WATCH__ = {
        runningBuild,
        settleMs,
        intervalMs,
      };
    },
    { runningBuild, settleMs: options.settleMs ?? 400, intervalMs: options.intervalMs ?? 60_000 },
  );
  await page.route("**/api/**", (route) => route.fulfill({ status: 401, json: { error: "Not signed in." } }));
  await page.route("**/sw.js", (route) => {
    if (worker.status && worker.status !== 200) return route.fulfill({ status: worker.status, body: "unavailable" });
    return route.fulfill({ status: 200, contentType: "text/javascript", body: worker.body ?? newerWorker });
  });
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Welcome back", level: 1 })).toBeVisible();
}

test("the new-version notice stays hidden on first load, then offers Reload", async ({ page }) => {
  await openWatchedPage(page, { body: newerWorker }, { settleMs: 900 });
  await expect(page.getByRole("status", { name: "New version available" })).toHaveCount(0);
  await expect(page.getByRole("status", { name: "New version available" })).toBeVisible({ timeout: 4000 });
  await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Dismiss" })).toBeVisible();
});

test("the same build, a failed worker read, and Dismiss keep the notice away", async ({ page }) => {
  await openWatchedPage(page, { body: sameWorker }, { settleMs: 200 });
  await page.waitForTimeout(700);
  await expect(page.getByRole("status", { name: "New version available" })).toHaveCount(0);

  await openWatchedPage(page, { status: 503 }, { settleMs: 200 });
  await page.waitForTimeout(700);
  await expect(page.getByRole("status", { name: "New version available" })).toHaveCount(0);

  await openWatchedPage(page, { body: newerWorker }, { settleMs: 200, intervalMs: 300 });
  const notice = page.getByRole("status", { name: "New version available" });
  await expect(notice).toBeVisible({ timeout: 4000 });
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(notice).toHaveCount(0);
  await page.waitForTimeout(800);
  await expect(notice).toHaveCount(0);
});

test("Reload on the notice refreshes the page", async ({ page }) => {
  await openWatchedPage(page, { body: newerWorker }, { settleMs: 200 });
  await expect(page.getByRole("status", { name: "New version available" })).toBeVisible({ timeout: 4000 });
  const before = await page.evaluate(() => performance.timeOrigin);
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "Reload" }).click()]);
  const after = await page.evaluate(() => performance.timeOrigin);
  expect(after).not.toBe(before);
  await expect(page).not.toHaveURL(/[?&]_sv=/);
});

test("the notice fits a phone and a desktop without covering the page heading", async ({ page }) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await openWatchedPage(page, { body: newerWorker }, { settleMs: 200 });
    const notice = page.getByRole("status", { name: "New version available" });
    await expect(notice).toBeVisible({ timeout: 4000 });
    const heading = page.getByRole("heading", { name: "Welcome back", level: 1 });
    await expect(heading).toBeVisible();
    const noticeBox = await notice.boundingBox();
    const headingBox = await heading.boundingBox();
    expect(noticeBox).toBeTruthy();
    expect(headingBox).toBeTruthy();
    expect(noticeBox!.x).toBeGreaterThanOrEqual(0);
    expect(noticeBox!.x + noticeBox!.width).toBeLessThanOrEqual(width + 1);
    expect(noticeBox!.y).toBeGreaterThan(headingBox!.y + headingBox!.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  }
});
