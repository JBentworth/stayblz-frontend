/**
 * Claim Game Race Entries keeps filters, count, and scroll after opening a horse
 * Profile and coming Back. Fixture horses only.
 */
import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

function runner(index: number, match: boolean) {
  return {
    id: match ? `filter-mare-${index}` : `decoy-${index}`,
    horseName: match ? `Filter Mare ${index}` : `Decoy Colt ${index}`,
    sire: "Into Mischief",
    dam: "Sample Dam",
    damSire: "Sample Damsire",
    sex: match ? "filly" : "colt",
    claimingPrice: 12000 + index * 500,
    isClaiming: match,
    claimingLabel: match ? `CLAIM FOR $${(12000 + index * 500).toLocaleString("en-US")}` : "Not a claiming race",
    raceType: match ? "Claiming" : "Allowance",
    track: "Saratoga",
    raceNumber: String((index % 8) + 1),
    raceDate: "2026-12-26",
    purseUsd: 45000,
    trainer: `Trainer ${index}`,
    valueScore: match ? 400 - index : 50,
    ownBlackType: match,
    ownBlackTypeText: match ? "At 2: 1st Spinaway S." : "",
    damBlackType: match,
    damBlackTypeText: match ? "1st Frizette S." : "",
    firstDamText: match ? "1st Frizette S." : "",
    profilePath: match ? `/h/filter-mare-${index}` : `/h/decoy-${index}`,
  };
}

const matches = Array.from({ length: 12 }, (_, index) => runner(index + 1, true));
const decoys = Array.from({ length: 8 }, (_, index) => runner(index + 1, false));
const runners = [...matches, ...decoys];

function boardMatches(row: (typeof runners)[number], url: URL): boolean {
  if (url.searchParams.get("claimingOnly") === "1" && row.isClaiming === false) return false;
  const sex = url.searchParams.get("sex");
  if (sex === "fm" && row.sex !== "filly" && row.sex !== "mare") return false;
  const signal = url.searchParams.get("signal");
  if (signal) {
    const wanted = signal.split(",").map((item) => item.trim()).filter(Boolean);
    const hit = wanted.some((id) => (id === "own" && row.ownBlackType) || (id === "dam" && row.damBlackType));
    if (!hit) return false;
  }
  return true;
}

async function install(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: member } });
    }
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true } });
    }
    if (path === "/api/claim-game/status") {
      return route.fulfill({ json: { available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false } });
    }
    if (path === "/api/claim-game/picks") {
      return route.fulfill({ json: { picks: [], nearMisses: [], exactMatchCount: 0, updatedAt: "2026-12-21T18:00:00.000Z" } });
    }
    if (path === "/api/claim-game/preferences") return route.fulfill({ status: 404, json: {} });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { items: [] } });
    if (path === "/api/claim-game/board") {
      const limit = Number(url.searchParams.get("limit") ?? "15") || 15;
      const offset = Number(url.searchParams.get("offset") ?? "0") || 0;
      const rows = runners.filter((row) => boardMatches(row, url));
      await new Promise((resolve) => setTimeout(resolve, 250));
      return route.fulfill({
        json: {
          entries: rows.slice(offset, offset + limit),
          totalEntries: rows.length,
          hasMore: offset + limit < rows.length,
          availableSires: ["Into Mischief"],
          tracks: ["Saratoga"],
          dates: ["2026-12-26"],
        },
      });
    }
    if (path.startsWith("/api/public/horses/") && path.endsWith("/share")) {
      const id = decodeURIComponent(path.slice("/api/public/horses/".length, -"/share".length));
      const horse = runners.find((row) => row.id === id);
      return route.fulfill({
        json: {
          id,
          name: horse?.horseName ?? "Filter Mare",
          source: "race_data",
          breed: "Thoroughbred",
          trainer: horse?.trainer ?? "",
          sex: horse?.sex ?? "filly",
          sire: "Into Mischief",
          dam: "Sample Dam",
          starts: 4,
          wins: 1,
          code: "gallops",
        },
      });
    }
    if (path.startsWith("/api/public/horses/") && path.endsWith("/history")) {
      return route.fulfill({ json: { races: [], careerStats: { starts: 4, wins: 1 } } });
    }
    if (path.startsWith("/api/public/horses/") && path.endsWith("/claim-value")) {
      return route.fulfill({ json: { stored: false } });
    }
    return route.fulfill({ json: {} });
  });
}

async function applyJasonFilters(page: Page) {
  await expect(page.getByRole("heading", { name: "Claim Game" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("tab", { name: "Race Entries" }).click();
  await expect(page.getByRole("heading", { name: "Race Entries" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Filter Mare 1", { exact: true })).toBeVisible();
  await expect(page.locator(".cg-entries-head .cg-copy")).toContainText("20 horses");

  await page.getByRole("button", { name: "Filters" }).click();
  const filters = page.getByRole("dialog", { name: "Filters" });
  await filters.getByRole("radio", { name: "Claiming only" }).click();
  await filters.getByRole("button", { name: "Fillies & Mares" }).click();
  await filters.getByRole("button", { name: "Own black type" }).click();
  await filters.getByRole("button", { name: "1st-dam black type" }).click();
  await expect(filters.getByRole("button", { name: /Show \d+ horses?/ })).toBeVisible();
  await filters.getByRole("button", { name: /Show/ }).click();
  await expect(filters).toBeHidden();
  await expect(page.locator(".cg-filter-badge")).toHaveText("4");
  await expect(page.locator(".cg-entries-head .cg-copy")).toContainText("12 horses");
  await expect(page.locator(".cg-entries-head .cg-copy")).toContainText("hottest claims first");
  await expect(page.getByLabel("Active filters")).toContainText("Claiming only");
  await expect(page.getByLabel("Active filters")).toContainText("Fillies & Mares");
  await expect(page.getByLabel("Active filters")).toContainText("Own black type");
  await expect(page.getByLabel("Active filters")).toContainText("1st-dam black type");
  await expect(page).toHaveURL(/race=claiming/);
  await expect(page).toHaveURL(/sex=fm/);
  await expect(page).toHaveURL(/signal=own/);
}

async function openHorseEight(page: Page) {
  const card = page.locator(".cg-pick").filter({ hasText: "Filter Mare 8" });
  const profile = card.getByRole("link", { name: "Profile" });
  await profile.scrollIntoViewIfNeeded();
  await expect(card).toBeVisible();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(80);
  await profile.click();
  await expect(page).toHaveURL(/\/h\/filter-mare-8/);
  await expect(page.getByRole("heading", { name: "Filter Mare 8" })).toBeVisible({ timeout: 15_000 });
  return before;
}

async function assertRestored(page: Page, scrollBefore: number) {
  await expect(page).toHaveURL(/\/claim-game/);
  await expect(page.getByRole("heading", { name: "Race Entries" })).toBeVisible();
  await expect(page.getByText("Loading race entries…")).toHaveCount(0);
  await expect(page.getByText("Opening Claim Game…")).toHaveCount(0);
  await expect(page.locator(".cg-filter-badge")).toHaveText("4");
  await expect(page.locator(".cg-entries-head .cg-copy")).toContainText("12 horses");
  await expect(page.locator(".cg-entries-head .cg-copy")).not.toContainText("20 horses");
  await expect(page.getByLabel("Active filters")).toContainText("Claiming only");
  await expect(page.getByLabel("Active filters")).toContainText("Fillies & Mares");
  await expect(page.getByText("Filter Mare 8", { exact: true })).toBeVisible();
  await expect(page.getByText("Decoy Colt 1", { exact: true })).toHaveCount(0);
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeGreaterThan(80);
  const after = await page.evaluate(() => window.scrollY);
  expect(Math.abs(after - scrollBefore)).toBeLessThan(160);
}

test("in-app Back from a Race Entries profile keeps filters, count, and scroll", async ({ page }) => {
  test.setTimeout(60_000);
  await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Claim Game" })).toBeVisible({ timeout: 20_000 });
  await applyJasonFilters(page);
  const scrollBefore = await openHorseEight(page);
  await page.getByRole("button", { name: "Back" }).click();
  await assertRestored(page, scrollBefore);
});

test("browser back from a Race Entries profile keeps filters, count, and scroll", async ({ page }) => {
  test.setTimeout(60_000);
  await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Claim Game" })).toBeVisible({ timeout: 20_000 });
  await applyJasonFilters(page);
  const scrollBefore = await openHorseEight(page);
  await page.goBack();
  await assertRestored(page, scrollBefore);
});
