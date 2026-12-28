/**
 * Claim Game My Targets cards: horse snapshot, profile links, and compact black type.
 * Fixture horses only.
 */
import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };
const raceDay = new Date().toLocaleDateString("en-CA", { timeZone: "America/Denver" });

const richTarget = {
  id: "watch-rich",
  horseKey: `value-filly|${raceDay}|los-alamitos`,
  horseName: "Value Filly",
  raceDate: raceDay,
  trackName: "Los Alamitos",
  raceNumber: 4,
  claimingPrice: 16000,
  claimingLabel: "CLAIM FOR $16,000",
  sire: "Real Stallion",
  dam: "Real Dam",
  damSire: "Real Damsire",
  pedigree: "Real Stallion × Real Dam, by Real Damsire",
  sex: "filly",
  age: 4,
  sexLabel: "Filly",
  sexAgeLabel: "Filly — 4yo",
  recordLine: "11 sts: 3-5-3",
  earningsUsd: 96000,
  earningsToTag: 6,
  salesHistoryText: "KEESEP 24 $90K",
  salePriceUsd: 90000,
  trainer: "Value Trainer",
  postTime: "1:40 PM MT",
  pickScore: 72,
  valueScore: 88,
  whyPills: ["Earned 6× tag", "Black-type placed", "Black-type dam"],
  whySummary: "Value Filly has earned $96,000 against a $16,000 tag (6× the tag).",
  ownBlackType: true,
  damBlackType: true,
  ownBlackTypeText: "At 3: 3rd Mike Lee S",
  damBlackTypeText: "Dam stakes winner",
  firstDamText: "Dam stakes winner",
  ownStakesWinner: true,
  ownStakesPlaced: true,
  damStakesWinner: false,
  damStakesPlaced: false,
  stayblzProfileUrl: "/h/value-filly",
  profilePath: "/h/value-filly",
  equibaseUrl: "https://www.equibase.com/profiles/Results.cfm?type=Horse&refno=99",
  valueEntryId: "value-rich",
  alertBeforePost: true,
  status: "watching",
};

const sparseTarget = {
  id: "watch-otago",
  horseKey: "otago|2026-12-20|mahoning-valley",
  horseName: "Otago",
  raceDate: "2026-12-20",
  trackName: "Mahoning Valley",
  raceNumber: 3,
  ownBlackType: false,
  damBlackType: false,
  ownStakesWinner: null,
  ownStakesPlaced: null,
  damStakesWinner: null,
  damStakesPlaced: null,
  alertBeforePost: false,
  status: "watching",
};

async function install(page: Page, items: Record<string, unknown>[], picks: Record<string, unknown>[] = []) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true } });
    }
    if (path === "/api/claim-game/status") {
      return route.fulfill({
        json: {
          available: true,
          hasAccess: true,
          hasConsent: true,
          hasPaymentMethod: true,
          complimentary: false,
          priceCents: 9900,
          priceFormatted: "$99",
          interval: "month",
        },
      });
    }
    if (path === "/api/claim-game/picks") {
      if (!picks.length) return route.fulfill({ status: 404, json: { error: "Not found" } });
      return route.fulfill({ json: { window: "week", picks } });
    }
    if (path === "/api/claim-game/preferences") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/claim-game/board") return route.fulfill({ json: { tiers: [], totalEntries: 0, emptyReason: "No picks." } });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { items } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
}

async function openTargets(page: Page) {
  await page.goto("/claim-game?tab=targets");
  await expect(page.getByRole("heading", { name: "My Targets" })).toBeVisible();
  // Main groups targets whose race date has passed under a collapsed "Past races" section.
  const past = page.locator("details.cg-past-targets");
  await expect(page.locator(".cg-target").first()).toBeAttached();
  if (await past.count()) {
    if ((await past.getAttribute("open")) === null) await past.locator("summary").click();
    await expect(past).toHaveAttribute("open", "");
  }
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test("a rich My Targets card shows the snapshot, profile links, and populated black type", async ({ page }) => {
  await install(page, [richTarget]);
  await page.setViewportSize({ width: 1280, height: 900 });
  await openTargets(page);
  const card = page.locator(".cg-target").filter({ hasText: "Value Filly" });
  await expect(card.getByRole("link", { name: "Value Filly" })).toHaveAttribute("href", "/h/value-filly");
  await expect(card.getByRole("link", { name: "View Horse Profile" })).toHaveAttribute("href", "/h/value-filly");
  await expect(card.getByRole("link", { name: "Equibase" })).toHaveAttribute("href", richTarget.equibaseUrl);
  await expect(card.getByText("CLAIM FOR $16,000")).toBeVisible();
  await expect(card.getByText("Filly — 4yo")).toBeVisible();
  await expect(card.getByText("Real Stallion × Real Dam, by Real Damsire")).toBeVisible();
  await expect(card.getByText("11 sts: 3-5-3 · $96,000 · 6× tag")).toBeVisible();
  await expect(card.locator(".cg-target-snap").getByText("KEESEP 24 $90K", { exact: true })).toBeVisible();
  await expect(card.locator(".cg-target-snap").getByText("Trainer Value Trainer")).toBeVisible();
  await expect(card.getByText("Earned 6× tag")).toBeVisible();
  await expect(card.getByText("Value Filly has earned $96,000 against a $16,000 tag (6× the tag).")).toBeVisible();
  await expect(card.locator(".cg-bt-summary")).toContainText("At 3: 3rd Mike Lee S");
  await expect(card.locator(".cg-bt-summary")).toContainText("Dam stakes winner");
  await expect(card.getByRole("row", { name: /Dam stakes winner/ })).toHaveCount(0);
  await expect(card.getByText("No black type on file")).toHaveCount(0);
  await expect(card.getByRole("button", { name: /Alert on/ })).toBeVisible();
  await expect(card.getByRole("button", { name: "Watching" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Targeting" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Claimed" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Passed" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Barn and vet notes" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Remove" })).toBeVisible();
  await card.getByRole("link", { name: "Value Filly" }).click();
  await expect(page).toHaveURL(/\/h\/value-filly/);
});

test("My Targets copy Top 20 black type onto a sparse watchlist row", async ({ page }) => {
  await install(
    page,
    [{
      id: "watch-skull",
      horseName: "Skull My Love",
      raceDate: raceDay,
      ownBlackType: false,
      entry: { id: "skull", horseName: "Skull My Love", raceDate: raceDay, ownBlackType: false },
    }],
    [{
      id: "skull",
      horseName: "Skull My Love",
      track: "Oaklawn Park",
      raceNumber: 5,
      raceDate: raceDay,
      claimingPrice: 10000,
      claimingLabel: "CLAIM FOR $10,000",
      sex: "F",
      age: 4,
      ownBlackType: true,
      ownBlackTypeText: "At 3: 1st Honeybee S.",
      damBlackType: true,
    }],
  );
  await openTargets(page);
  const card = page.locator(".cg-target").filter({ hasText: "Skull My Love" });
  await expect(card.locator(".cg-bt-summary")).toContainText("At 3: 1st Honeybee S.");
  await expect(card.getByText("No black type on file")).toHaveCount(0);
});

test("a horse with no black type hides the empty dash rows", async ({ page }) => {
  await install(page, [sparseTarget]);
  await openTargets(page);
  const card = page.locator(".cg-target").filter({ hasText: "Otago" });
  await expect(card.getByText("Otago")).toBeVisible();
  await expect(card.getByRole("link", { name: "View Horse Profile" })).toHaveCount(0);
  await expect(card.getByRole("link", { name: "Equibase" })).toHaveCount(0);
  await expect(card.getByText("No black type on file")).toBeVisible();
  await expect(card.locator(".cg-bt-table")).toHaveCount(0);
  await expect(card.locator(".cg-bt-summary")).toHaveCount(0);
  await expect(card.getByText("—")).toHaveCount(0);
  await expect(card.getByRole("row", { name: /Own black type/ })).toHaveCount(0);
  await expect(card.getByRole("button", { name: /Alert off/ })).toBeVisible();
  await expect(card.getByRole("button", { name: "Remove" })).toBeVisible();
});

test("My Targets cards stay inside a 390px phone and a desktop width", async ({ page }) => {
  await install(page, [richTarget, sparseTarget]);
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await openTargets(page);
    await expect(page.getByRole("link", { name: "View Horse Profile" })).toBeVisible();
    await expect(page.getByText("No black type on file")).toBeVisible();
    await noOverflow(page);
    const card = page.locator(".cg-target").first();
    const cardBox = await card.boundingBox();
    expect(cardBox?.width ?? 0).toBeLessThanOrEqual(width);
    const pill = card.locator(".cg-why-pills li").first();
    const pillBox = await pill.boundingBox();
    expect(pillBox?.height ?? 0).toBeLessThan(48);
    const claim = card.locator(".cg-claim-pill");
    const claimBox = await claim.boundingBox();
    const nameBox = await card.locator(".cg-pick-name").boundingBox();
    expect((claimBox?.y ?? 0)).toBeGreaterThan((nameBox?.y ?? 0) + 8);
    expect(Math.abs((claimBox?.x ?? 0) - (nameBox?.x ?? 0))).toBeLessThan(24);
  }
});
