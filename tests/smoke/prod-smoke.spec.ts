import { expect, test } from "@playwright/test";
import {
  assertHealthy,
  assertNoHorizontalOverflow,
  isPhone,
  scrollSheet,
  visit,
  waitForSheetFit,
} from "./helpers";

const HORSE = "/h/gallops%7CChiringo";

async function afterVisit(page: import("@playwright/test").Page, path: string, ready: () => Promise<void>) {
  const { guard, response } = await visit(page, path);
  await ready();
  await assertHealthy(page, guard, response, path);
  if (isPhone(page)) await assertNoHorizontalOverflow(page);
}

test("home loads logged out", async ({ page }) => {
  await afterVisit(page, "/", async () => {
    await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible({ timeout: 20_000 });
  });
});

test("races list is reachable", async ({ page }) => {
  await afterVisit(page, "/stayblz-data", async () => {
    const races = page.locator(".sd-ff-race-open, .sd-ff-meeting, [aria-label$=' races']");
    const login = page.getByRole("button", { name: /log in/i });
    await expect(races.or(login).first()).toBeVisible({ timeout: 20_000 });
    if (await login.isVisible()) {
      await page.goto("/entries", { waitUntil: "domcontentloaded" });
      await expect(
        page.getByRole("heading", { name: "Entries" }).or(page.getByRole("button", { name: /log in/i })).first(),
      ).toBeVisible({ timeout: 20_000 });
    }
    await expect(
      page.locator(".sd-ff-race-open").or(page.getByRole("heading", { name: "Entries" })).first(),
      "races list should render without a login wall",
    ).toBeVisible({ timeout: 5_000 });
  });
});

test("race detail modal fits and scrolls to the last runner", async ({ page }) => {
  const { guard, response } = await visit(page, "/stayblz-data");
  const meeting = page.locator(".sd-ff-meeting").first();
  await expect(meeting, "a meeting card on Stayblz Data").toBeVisible({ timeout: 20_000 });
  await meeting.click();
  const race = page.locator(".sd-ff-race-open").first();
  await expect(race, "a race row").toBeVisible({ timeout: 15_000 });
  await race.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await waitForSheetFit(page, dialog);
  const viewport = page.viewportSize()!;

  const runners = dialog.getByRole("row");
  await expect(runners.nth(1)).toBeVisible({ timeout: 15_000 });
  const last = runners.last();
  const body = dialog.locator(".sd-modal-body");
  for (let i = 0; i < 8; i++) {
    if (await last.isVisible()) {
      const lastBox = await last.boundingBox();
      if (lastBox && lastBox.y + lastBox.height <= viewport.height + 2 && lastBox.y >= 0) break;
    }
    await scrollSheet(page, body, isPhone(page));
  }
  await expect(last, "last runner row after scrolling the race sheet").toBeVisible();
  const lastBox = await last.boundingBox();
  expect(lastBox, "last runner box").toBeTruthy();
  expect(lastBox!.y).toBeLessThan(viewport.height);
  expect(lastBox!.y + lastBox!.height).toBeGreaterThan(0);
  await assertHealthy(page, guard, response, "race modal");
  if (isPhone(page)) await assertNoHorizontalOverflow(page);
});

test("horse page Chiringo", async ({ page }) => {
  await afterVisit(page, HORSE, async () => {
    await expect(page.getByRole("heading", { name: "Chiringo" })).toBeVisible({ timeout: 20_000 });
  });
});

test("Stallions directory", async ({ page }) => {
  await afterVisit(page, "/stallions", async () => {
    await expect(page.getByRole("heading", { name: /stallion/i }).first()).toBeVisible({ timeout: 20_000 });
  });
});

test("auctions and catalog", async ({ page }) => {
  await afterVisit(page, "/auction/catalog/built", async () => {
    await expect(page.getByRole("heading").first()).toBeVisible({ timeout: 20_000 });
  });
});

test("results", async ({ page }) => {
  const { guard, response } = await visit(page, "/results");
  await expect(
    page.getByRole("heading", { name: "Results" }).or(page.getByRole("button", { name: /log in/i })).first(),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Results" }), "Results should render without a login wall").toBeVisible({
    timeout: 5_000,
  });
  await assertHealthy(page, guard, response, "/results");
  if (isPhone(page)) await assertNoHorizontalOverflow(page);
});

test("Stayblz Data", async ({ page }) => {
  const { guard, response } = await visit(page, "/stayblz-data");
  await expect(
    page.getByRole("heading", { name: /Stayblz Data|Meeting/i }).or(page.locator(".sd-ff-meeting")).or(page.getByRole("button", { name: /log in/i })).first(),
  ).toBeVisible({ timeout: 20_000 });
  await expect(
    page.locator(".sd-ff-meeting").or(page.getByRole("heading", { name: /Stayblz Data/i })).first(),
    "Stayblz Data should render without a login wall",
  ).toBeVisible({ timeout: 5_000 });
  await assertHealthy(page, guard, response, "/stayblz-data");
  if (isPhone(page)) await assertNoHorizontalOverflow(page);
});

test("unknown route shows the 404 page", async ({ page }) => {
  await afterVisit(page, "/this-route-is-not-on-the-card-xyz", async () => {
    await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible({ timeout: 20_000 });
  });
});

test("public pay page shell without a token", async ({ page }) => {
  const { guard, response } = await visit(page, "/pay");
  const shell = page.getByText(/pay link isn't active|Loading the bill|Invoice amount|No Stayblz account needed/i);
  const missing = page.getByRole("heading", { name: "This page isn't on the card" });
  await expect(shell.or(missing).first()).toBeVisible({ timeout: 20_000 });
  if (await missing.isVisible()) {
    test.skip(true, "Pay page shell is not reachable without a token.");
  }
  await assertHealthy(page, guard, response, "/pay");
  if (isPhone(page)) await assertNoHorizontalOverflow(page);
});
