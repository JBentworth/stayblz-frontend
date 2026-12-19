/**
 * Claim Game Stayblz AI. Horses are fixture data for this file only.
 */
import { expect, test, type Page } from "@playwright/test";
import { copyFile, mkdir } from "node:fs/promises";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

const party = {
  id: "party",
  horseName: "Party in the Army",
  age: 3,
  sex: "colt",
  breedingFuture: "breeding_future",
  sire: "Army Mule",
  dam: "Party Like Grandma",
  damSire: "Desert Party",
  claimingPrice: 55000,
  isOptionalClaiming: true,
  track: "Belmont Park",
  raceNumber: 9,
  raceDate: "2026-12-20",
  postTimeLocal: "1:40 PM",
  postTimeZone: "MT",
  trainer: "Jeremiah C. Englehart",
  ownBlackType: true,
  ownBlackTypeText: "At 3: 3rd Mike Lee S",
  earningsUsd: 305231,
  whyValue: "own black type; career earnings on the card.",
  vetListChecked: false,
  salesChecked: true,
  vetChecked: true,
  standout: true,
  managerNotes: "secret barn note",
  profilePath: "/h/ff_party?promptFollow=1",
};

const partial = {
  id: "partial",
  horseName: "Only a Name",
  sire: "Some Sire",
  claimingPrice: 8000,
};

const board = {
  standouts: [party],
  tiers: [{ label: "Claiming entries", entries: [party, partial] }],
  totalEntries: 2,
};

async function install(page: Page, ai: "on" | "off" | "locked") {
  const runs: { path: string; body: unknown }[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/claim-game/status") {
      return route.fulfill({ json: { available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false, priceCents: 9900, priceFormatted: "$99", interval: "month" } });
    }
    if (path === "/api/claim-game/reports") return route.fulfill({ json: { reports: [] } });
    if (path === "/api/claim-game/board") return route.fulfill({ json: board });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { watchlist: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/ai/status") {
      if (ai === "off") return route.fulfill({ json: { available: false, subscribed: false, complimentary: false } });
      if (ai === "locked") return route.fulfill({ json: { available: true, subscribed: false, complimentary: false, hasConsent: false, priceCents: 1900, priceFormatted: "$19/month" } });
      return route.fulfill({ json: { available: true, complimentary: true, subscribed: true, hasConsent: true, hasPaymentMethod: true } });
    }
    if (path === "/api/ai/usage") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/ai/claim-value" && method === "POST") {
      runs.push({ path, body: route.request().postDataJSON() });
      return route.fulfill({
        json: {
          draft: true,
          requiresReview: true,
          horseName: "Party in the Army",
          nameLine: "Party in the Army (Army Mule × Party Like Grandma (Desert Party))",
          pedigree: "Army Mule × Party Like Grandma (Desert Party)",
          breedingFutureLabel: "Breeding-future prospect",
          headline: "Draft for review",
          explanation: "Own black type against the stored tag.",
          valueVersusTag: ["Career earnings $305,231 (5.5x the $55,000 tag)"],
          risks: ["Vet's list: Not checked"],
          notChecked: ["Vet's list: Not checked"],
          entryId: "11111111-1111-4111-8111-111111111111",
          usage: { feature: "claiming_value" },
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  return runs;
}

async function fits(page: Page) {
  const box = await page.evaluate(() => {
    const doc = document.documentElement;
    const small: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(".cg-page button, .cg-page a, .ai-drawer button, .ai-drawer a")) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.width < 43.5 || rect.height < 43.5) small.push(`${el.getAttribute("aria-label") || el.innerText.replace(/\s+/g, " ").trim().slice(0, 40)} ${rect.width.toFixed(1)}x${rect.height.toFixed(1)}`);
    }
    return { overflow: doc.scrollWidth - doc.clientWidth, small };
  });
  expect(box.overflow, box.small.join("\n")).toBeLessThanOrEqual(1);
  expect(box.small, box.small.join("\n")).toEqual([]);
}

async function saveShot(page: Page, file: string, locator?: string) {
  const dest = test.info().outputPath(file);
  if (locator) await page.locator(locator).screenshot({ path: dest });
  else await page.screenshot({ path: dest, fullPage: true });
  const artifacts = "/opt/cursor/artifacts";
  await mkdir(artifacts, { recursive: true }).catch(() => undefined);
  await copyFile(dest, `${artifacts}/${file}`).catch(() => undefined);
}

test("a horse card asks for claiming value and shows the parents beside the name", async ({ page }) => {
  const runs = await install(page, "on");
  await page.goto("/claim-game");
  const ask = page.getByRole("button", { name: "Explain claiming value for Party in the Army" });
  await expect(ask.first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Party in the Army" }).first()).toBeVisible();
  await expect(page.getByText("Army Mule × Party Like Grandma, by Desert Party").first()).toBeVisible();
  await expect(page.locator(".cg-page")).not.toContainText("$19");
  await expect(page.locator(".cg-page")).not.toContainText("$0.25");
  await expect(page.getByText("Barn / manager").first()).toBeVisible();
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await fits(page);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await saveShot(page, "claim-game-row-1440.png");
  await page.setViewportSize({ width: 390, height: 844 });
  await saveShot(page, "claim-ai-board-390.png");
  await ask.first().click();
  await expect(page.getByRole("heading", { name: "Claiming value" })).toBeVisible();
  await expect(page.locator(".ai-pill", { hasText: "Draft for review" })).toBeVisible();
  await expect(page.locator(".ai-pill", { hasText: "Not checked" })).toBeVisible();
  await expect(page.getByText("Own black type against the stored tag.")).toBeVisible();
  await expect(page.getByText("Career earnings $305,231 (5.5x the $55,000 tag)")).toBeVisible();
  await expect(page.getByText("Vet's list: Not checked").first()).toBeVisible();
  await expect(page.getByText("saved Claim Game record")).toBeVisible();
  await expect(page.locator(".ai-drawer")).not.toContainText("$19");
  await expect(page.locator(".ai-drawer")).not.toContainText("secret barn note");
  expect(runs).toHaveLength(1);
  expect(runs[0].path).toBe("/api/ai/claim-value");
  const body = runs[0].body as { horseName: string; horseId: string; raceDate: string; trackName: string; entryId?: string; claimEntryId?: string };
  expect(body.horseName).toBe("Party in the Army");
  expect(body.horseId).toBe("ff_party");
  expect(body.raceDate).toBe("2026-12-20");
  expect(body.trackName).toBe("Belmont Park");
  expect(body.entryId).toBeUndefined();
  expect(body.claimEntryId).toBeUndefined();
  expect(JSON.stringify(body)).not.toContain("secret barn note");
  expect(JSON.stringify(body)).not.toContain("305231");
  await fits(page);
  await saveShot(page, "claim-ai-draft-390.png", ".ai-drawer");
  await page.setViewportSize({ width: 1440, height: 900 });
  await fits(page);
  await saveShot(page, "claim-ai-draft-1440.png", ".ai-drawer");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("switch", { name: "Dark mode" }).click();
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await fits(page);
  }
  await ask.first().click();
  await expect(page.getByText("Own black type against the stored tag.")).toBeVisible();
  await fits(page);
});

test("a horse without a race still uses the claiming-value request", async ({ page }) => {
  const runs = await install(page, "on");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await page.getByRole("button", { name: "Explain claiming value for Only a Name" }).click();
  await expect(page.getByText("Own black type against the stored tag.")).toBeVisible();
  await expect(page.locator(".ai-pill", { hasText: "Draft for review" })).toBeVisible();
  expect(runs.map((run) => run.path)).toEqual(["/api/ai/claim-value"]);
  const body = runs[0].body as { horseName: string; sire?: string; notes?: string; form?: unknown };
  expect(body.horseName).toBe("Only a Name");
  expect(body.sire).toBeUndefined();
  expect(body.notes).toBeUndefined();
  expect(body.form).toBeUndefined();
  await fits(page);
});

test("Stayblz AI stays off the board until it is on, and a locked open shows the existing unlock", async ({ page }) => {
  await install(page, "off");
  await page.goto("/claim-game");
  await expect(page.getByRole("link", { name: /Party in the Army/ }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Explain claiming value/ })).toHaveCount(0);

  const runs = await install(page, "locked");
  await page.goto("/claim-game");
  await page.getByRole("button", { name: "Explain claiming value for Party in the Army" }).first().click();
  await expect(page.getByRole("link", { name: "Unlock Stayblz AI" })).toBeVisible();
  await expect(page.locator(".ai-drawer")).toContainText("$19/month");
  await expect(page.locator(".cg-page")).not.toContainText("$19");
  expect(runs).toHaveLength(0);
});
