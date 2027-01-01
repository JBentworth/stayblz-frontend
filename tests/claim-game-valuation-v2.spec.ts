import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };
const ARTIFACTS = "/opt/cursor/artifacts";

function pick(partial: Record<string, unknown>) {
  return {
    track: "Oaklawn Park",
    raceNumber: 5,
    raceDate: "2026-12-27",
    claimingPrice: 20000,
    claimingLabel: "CLAIM FOR $20,000",
    sex: "F",
    age: 4,
    sire: "Creative Cause",
    dam: "American Story",
    damSire: "Ghostzapper",
    stayblzScore: 78,
    sexTrackLabel: "fillies_mares",
    earningsUsd: 91400,
    purse: 42000,
    ...partial,
  };
}

async function install(page: Page, options: { delayPicksMs?: number } = {}) {
  await page.clock.setFixedTime(new Date("2026-12-27T18:00:00Z"));
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.account-owner", user.id);
  }, member);

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/health") return json({ ok: true });
    if (path === "/api/claim-game/status") {
      return json({ available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false });
    }
    if (path === "/api/claim-game/preferences") return json({ rules: {} });
    if (path === "/api/claim-game/picks") {
      if (options.delayPicksMs) await new Promise((resolve) => setTimeout(resolve, options.delayPicksMs));
      return json({
        window: "week",
        picks: [
          pick({
            id: "v2-up",
            horseName: "Calibrated Plus Filly",
            record: "12 sts: 4-3-2",
            careerStarts: 12,
            ageAndRunway: { points: 6, age: 4, careerStarts: 12, label: "Age & runway", summary: "4yo · 12 starts" },
            commercialValueEstimate: { label: "$21.6K", lowUsd: 21600, highUsd: 21600, vsClaimPercent: 8, basis: "Calibrated residual" },
          }),
          pick({
            id: "v2-down",
            horseName: "Calibrated Minus Filly",
            claimingPrice: 12500,
            claimingLabel: "CLAIM FOR $12,500",
            stayblzScore: 61,
            age: 6,
            record: "28 sts: 3-4-5",
            careerStarts: 28,
            ageAndRunway: { points: -7, age: 6, careerStarts: 28, label: "Age & runway", summary: "6yo · 28 starts" },
            commercialValueEstimate: { label: "$10K", lowUsd: 10000, highUsd: 10000, vsClaimPercent: -20, basis: "Calibrated residual" },
          }),
        ],
      });
    }
    if (path === "/api/claim-game/watchlist" || path === "/api/claim-game/targets") return json({ items: [] });
    if (path === "/api/claim-game/board") return json({ entries: [], totalEntries: 0, tracks: ["Oaklawn Park"], dates: ["2026-12-27"] });
    return json({});
  });
}

async function assertNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function assertNoticeClear(page: Page) {
  const notice = page.locator(".net-notice");
  if (!(await notice.count())) return;
  const box = await notice.boundingBox();
  expect(box).toBeTruthy();
  const header = page.locator(".gx-header, header").first();
  const headerBox = await header.boundingBox();
  if (headerBox && box) {
    expect(box.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height - 1);
  }
  const tabbar = page.locator(".gx-tabbar");
  if (await tabbar.count()) {
    const tabBox = await tabbar.boundingBox();
    if (tabBox && box) expect(box.y + box.height).toBeLessThanOrEqual(tabBox.y + 1);
  }
  const orb = page.locator(".ai-orb.ai-ask").first();
  if (await orb.count()) {
    const orbBox = await orb.boundingBox();
    if (orbBox && box) {
      const overlap = !(box.x + box.width < orbBox.x || orbBox.x + orbBox.width < box.x || box.y + box.height < orbBox.y || orbBox.y + orbBox.height < box.y);
      expect(overlap).toBeFalsy();
    }
  }
  const upcoming = page.getByText("UPCOMING RACE").first();
  if (await upcoming.count()) {
    const upBox = await upcoming.boundingBox();
    if (upBox && box) {
      const overlap = !(box.x + box.width < upBox.x || upBox.x + upBox.width < box.x || box.y + box.height < upBox.y || upBox.y + upBox.height < box.y);
      expect(overlap).toBeFalsy();
    }
  }
}

test("Claim Game cards show Race Record, Age & runway, and calibrated valuations", async ({ page }) => {
  mkdirSync(ARTIFACTS, { recursive: true });
  await install(page);
  for (const width of [390, 768, 1280, 1440] as const) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/claim-game?window=week");
    const plus = page.locator(".cg-pick").filter({ hasText: "Calibrated Plus Filly" });
    await expect(plus).toBeVisible({ timeout: 15_000 });
    await expect(plus.getByText("Race Record")).toBeVisible();
    await expect(plus.locator(".cg-grade-row").filter({ hasText: "Race Record" })).toContainText("12 sts: 4-3-2");
    await expect(plus.getByText("Not on file: Race Record")).toHaveCount(0);
    await expect(plus.getByText("Age & runway")).toBeVisible();
    await expect(plus.locator(".cg-age-runway")).toContainText("+6 pts");
    await expect(plus.locator(".cg-age-runway")).toContainText("4yo · 12 starts");
    await expect(plus.locator(".cg-commercial-vs")).toHaveText("+8% vs. $20K claim");
    const minus = page.locator(".cg-pick").filter({ hasText: "Calibrated Minus Filly" });
    await expect(minus.locator(".cg-commercial-vs")).toHaveText("−20% vs. $12.5K claim");
    await expect(minus.locator(".cg-age-runway")).toContainText("−7 pts");
    const cardOverflow = await plus.evaluate((node) => node.scrollWidth - node.clientWidth);
    expect(cardOverflow).toBeLessThanOrEqual(1);
    await assertNoOverflow(page);
    await plus.locator(".cg-grade-card").scrollIntoViewIfNeeded();
    await plus.screenshot({ path: `${ARTIFACTS}/claim-game-valuation-v2-${width}.png` });
    if (width === 390) {
      await minus.locator(".cg-grade-card").scrollIntoViewIfNeeded();
      await minus.screenshot({ path: `${ARTIFACTS}/claim-game-valuation-v2-minus-390.png` });
    }
  }
});

test("Still loading pill sits under the header and hides after 6 seconds", async ({ page }) => {
  mkdirSync(ARTIFACTS, { recursive: true });
  await install(page, { delayPicksMs: 16_000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game?window=week");
  const notice = page.locator(".net-notice");
  await expect(notice).toBeVisible({ timeout: 12_000 });
  await expect(notice).toContainText("Still loading");
  await expect(notice.getByRole("link", { name: "Details" })).toBeVisible();
  await assertNoticeClear(page);
  await page.screenshot({ path: `${ARTIFACTS}/claim-game-still-loading-390.png`, fullPage: false });
  await page.setViewportSize({ width: 1280, height: 800 });
  await assertNoticeClear(page);
  await page.screenshot({ path: `${ARTIFACTS}/claim-game-still-loading-1280.png`, fullPage: false });
  await expect(notice).toHaveCount(0, { timeout: 8_000 });
});
