import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const ARTIFACTS = "/opt/cursor/artifacts";
const ME = "11111111-1111-4111-8111-111111111111";

const member = {
  id: ME,
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

async function signIn(
  page: Page,
  mock?: { empty?: boolean; emptyStallions?: boolean; barnHorses?: boolean },
) {
  await page.addInitScript(
    ({ empty, emptyStallions }) => {
      localStorage.setItem("stayblz.theme", "light");
      if (empty) localStorage.setItem("stayblz.challenge.mockEmptySeason", "1");
      if (emptyStallions) localStorage.setItem("stayblz.challenge.mockEmptyStallions", "1");
    },
    { empty: Boolean(mock?.empty), emptyStallions: Boolean(mock?.emptyStallions) },
  );
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/ai/status") return route.fulfill({ json: { available: false } });
    if (path === "/api/claim-game/status") return route.fulfill({ json: { available: false } });
    if (mock?.barnHorses && path === "/api/community/me") {
      return route.fulfill({ json: { person: { id: ME, name: "Racing Member" }, settings: {} } });
    }
    if (mock?.barnHorses && path === `/api/community/people/${ME}/horses`) {
      return route.fulfill({
        json: {
          horses: [
            {
              id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
              name: "Moonflash Jewel",
              sex: "filly",
              sire: "First Moonflash",
              dam: "Jess Sass Me",
              foaledYear: 2026,
            },
          ],
          restricted: false,
        },
      });
    }
    if (mock?.barnHorses && path === "/api/inventory") {
      return route.fulfill({ json: { items: [] } });
    }
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
}

test("leaderboard hero, Breeders tab, search, and Top 3 podium", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.getByText("Bonus Pool", { exact: true })).toBeVisible();
  await expect(page.getByText("Total Industry Payouts")).toBeVisible();
  await expect(page.getByText("Active Nominated Horses")).toBeVisible();
  await expect(page.getByLabel("Founding 50 Wave 42 / 50 Founding Slots Claimed").first()).toBeVisible();
  await expect(page.getByText("80% Owner · 10% Breeder · 10% Stallion Farm")).toBeVisible();
  await expect(page.getByRole("link", { name: "Nominate a Horse" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Enroll a Stallion" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Top 3 podium" })).toBeVisible();
  await expect(page.getByText("1st Gold")).toBeVisible();
  await expect(page.getByText("2nd Silver")).toBeVisible();
  await expect(page.getByText("3rd Bronze")).toBeVisible();
  await mkdir(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_spotlight_hero_1280.png`, animations: "disabled" });

  await page.getByRole("tab", { name: "Breeders" }).click();
  await expect(page.getByRole("tab", { name: "Breeders" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("region", { name: "Top 3 podium" })).toBeVisible();
  await expect(page.getByText(/horses ·/).first()).toBeVisible();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_breeders_tab_1280.png`, animations: "disabled" });

  await page.getByRole("tab", { name: "Horses", exact: true }).click();
  await page.getByLabel("Search standings").fill("Flashin The Moon");
  await expect(page.getByRole("button", { name: /Flashin The Moon/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Jess A Zoomin/ })).toHaveCount(0);
  await page.getByLabel("Search standings").fill("Lazy E Ranch");
  await expect(page.locator(".sq-row, .sq-podium-card").first()).toBeVisible();
  await page.getByLabel("Search standings").fill("no-such-connection");
  await expect(page.getByRole("region", { name: "No matching horses" })).toBeVisible();
});

test("pre-season empty state invites the first nomination", async ({ page }) => {
  await signIn(page, { empty: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge");
  const empty = page.getByRole("region", { name: "Season Opening — Be First on the Board" });
  await expect(empty).toBeVisible();
  await expect(empty).toContainText("80% Owner · 10% Breeder · 10% Stallion Farm");
  await expect(empty.getByRole("link", { name: "Nominate a Horse" })).toHaveAttribute("href", "/challenge/nominate?role=offspring&breed=QH");
  await expect(empty.getByRole("link", { name: "Enroll a Stallion" })).toHaveAttribute("href", "/challenge/nominate?role=stallion&breed=QH");
  await mkdir(ARTIFACTS, { recursive: true });
  await empty.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${ARTIFACTS}/challenge_season_opening_1280.png`, animations: "disabled" });
});

test("Pick from My Horses fills the offspring nomination in one tap", async ({ page }) => {
  await signIn(page, { barnHorses: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/nominate?role=offspring");
  await expect(page.getByRole("heading", { name: "Offspring details" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pick from My Horses" })).toBeVisible();
  const card = page.getByRole("button", { name: /Moonflash Jewel/ });
  await expect(card).toBeVisible();
  await card.click();
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/Selected Moonflash Jewel/)).toBeVisible();
  await expect(page.getByLabel("Dam")).toHaveValue("Jess Sass Me");
  await expect(page.locator("label", { hasText: /^Sire slot/ }).locator("select")).toContainText("First Moonflash");
  await expect(page.getByRole("button", { name: "Or enter horse details manually" })).toBeVisible();
  await mkdir(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_pick_my_horses_1280.png`, animations: "disabled" });
});

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const root = document.documentElement;
    return { scroll: root.scrollWidth, client: root.clientWidth };
  });
  expect(overflow.scroll).toBeLessThanOrEqual(overflow.client + 1);
}

async function assertFillsWorkspace(page: Page) {
  const pageBox = await page.locator(".sq-page").boundingBox();
  const contentBox = await page.locator(".gx-content").boundingBox();
  expect(pageBox && contentBox).toBeTruthy();
  expect(pageBox!.width).toBeGreaterThan(contentBox!.width * 0.94);
}

test("Challenge pages fill the desktop workspace and stack on a phone", async ({ page }) => {
  await signIn(page);
  await mkdir(ARTIFACTS, { recursive: true });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await expect(page.locator(".sq-spotlight-layout")).toBeVisible();
  await expect(page.getByRole("region", { name: "Top 3 podium" })).toBeVisible();
  await assertFillsWorkspace(page);
  await assertNoHorizontalOverflow(page);
  const podiumCols = await page.locator(".sq-podium").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").length);
  expect(podiumCols).toBe(3);
  await page.screenshot({ path: `${ARTIFACTS}/challenge_fullwidth_leaderboard_1440.png`, animations: "disabled" });

  await page.goto("/challenge/nominate?role=offspring");
  await expect(page.getByRole("heading", { name: "Pick from My Horses" })).toBeVisible();
  await expect(page.getByLabel("Nomination summary")).toBeVisible();
  await assertFillsWorkspace(page);
  await assertNoHorizontalOverflow(page);
  const nominateCols = await page.locator(".sq-nominate-layout").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").length);
  expect(nominateCols).toBe(2);
  await page.screenshot({ path: `${ARTIFACTS}/challenge_fullwidth_nominate_1440.png`, animations: "disabled" });

  await page.goto("/challenge/payouts");
  await expect(page.getByRole("list", { name: "Payout Readiness" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Payout ledger" })).toBeVisible();
  await assertFillsWorkspace(page);
  await assertNoHorizontalOverflow(page);
  const payoutCols = await page.locator(".sq-payout-shell").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").length);
  expect(payoutCols).toBe(2);
  await page.screenshot({ path: `${ARTIFACTS}/challenge_fullwidth_payouts_1440.png`, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/challenge");
  await expect(page.getByRole("heading", { name: "Stayblz Racing Challenge" })).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await page.screenshot({ path: `${ARTIFACTS}/challenge_fullwidth_leaderboard_390.png`, animations: "disabled" });

  await page.goto("/challenge/nominate?role=offspring");
  await expect(page.getByRole("heading", { name: "Pick from My Horses" })).toBeVisible();
  await assertNoHorizontalOverflow(page);
  const nominateMobile = await page.locator(".sq-nominate-layout").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").length);
  expect(nominateMobile).toBe(1);
  await page.screenshot({ path: `${ARTIFACTS}/challenge_fullwidth_nominate_390.png`, animations: "disabled" });

  await page.goto("/challenge/payouts");
  await expect(page.getByRole("heading", { name: "Payout ledger" })).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await page.screenshot({ path: `${ARTIFACTS}/challenge_fullwidth_payouts_390.png`, animations: "disabled" });
});

test("QH and TB program toggle, All Divisions, LIVE badge, and breed badges work together", async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/challenge");
  await expect(page.getByText("LIVE · Auto-updating")).toBeVisible();
  await expect(page.getByText(/Updated just now|Updated \d+s ago/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Refresh" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Quarter Horses" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "All Breeds" })).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "All Divisions" })).toBeVisible();
  await expect(page.locator(".sq-breed-badge").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Flashin The Moon/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Flightline Kid/ })).toHaveCount(0);

  await page.getByRole("tab", { name: "Thoroughbreds" }).click();
  await expect(page.getByRole("tab", { name: "Thoroughbreds" })).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(/breed=TB/);
  await expect(page.getByRole("button", { name: /Flightline Kid/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Flashin The Moon/ })).toHaveCount(0);
  await expect(page.locator(".sq-breed-badge.is-tb").first()).toBeVisible();
  await expect(page.locator(".sq-pool-value").first()).not.toHaveText("$3,504,000");

  await page.getByRole("tab", { name: "Quarter Horses" }).click();
  await expect(page).toHaveURL(/breed=QH/);
  await expect(page.getByRole("button", { name: /Flashin The Moon/ })).toBeVisible();
  await expect(page.locator(".sq-breed-badge.is-qh").first()).toBeVisible();
  await expect(page.locator(".sq-pool-value").first()).toHaveText("$3,504,000");

  await page.getByRole("tab", { name: "All Divisions" }).click();
  await expect(page.getByRole("tab", { name: "All Divisions" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: /Flashin The Moon/ })).toBeVisible();

  await page.getByRole("tab", { name: "Owners" }).click();
  await expect(page.getByRole("tab", { name: "Owners" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Breeders" }).click();
  await expect(page.getByRole("tab", { name: "Breeders" })).toHaveAttribute("aria-selected", "true");
  await mkdir(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_breed_filters_1440.png`, animations: "disabled" });
});

test("nominate breed selector auto-fills from Pick from My Horses", async ({ page }) => {
  await signIn(page, { barnHorses: true });
  await page.goto("/challenge/nominate?role=offspring");
  await expect(page.getByLabel("Breed")).toBeVisible();
  await page.getByRole("button", { name: /Pretty Mischief/ }).click();
  await expect(page.getByLabel("Breed")).toHaveValue("TB");
  await expect(page.getByRole("tab", { name: "Thoroughbreds" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Quarter Horses" })).toBeDisabled();
  await expect(page.getByLabel("Nomination summary")).toContainText("Program Thoroughbred (TB)");
  await page.getByRole("button", { name: /Moonflash Jewel/ }).click();
  await expect(page.getByLabel("Breed")).toHaveValue("QH");
  await expect(page.getByRole("tab", { name: "Quarter Horses" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: /Stallion slot/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("Breed")).toBeVisible();
  await page.getByLabel("Breed").selectOption("TB");
  await expect(page.getByLabel("Breed")).toHaveValue("TB");
});

test("empty sire slots offer a switch to enroll a stallion", async ({ page }) => {
  await signIn(page, { emptyStallions: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/challenge/nominate?role=offspring");
  await expect(page.getByText("Founding 50 Wave (0 / 50 Founding Slots Claimed)")).toBeVisible();
  await expect(page.getByText("No stallions enrolled yet — enroll your stallion first or check back once stallion slots open.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await page.getByRole("button", { name: "Switch to Enroll a Stallion ($500)" }).click();
  await expect(page.getByRole("heading", { name: "Stallion slot application" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Enroll a stallion" })).toBeVisible();
  await mkdir(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: `${ARTIFACTS}/challenge_empty_sire_1280.png`, animations: "disabled" });
});
