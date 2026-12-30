/**
 * Compact Claim Game trainer lists. The preview cannot read production, so the
 * trainer names are the stored race-card names from a 2026-12-21 production read.
 */
import { expect, test, type Page } from "@playwright/test";
import { copyFile, mkdir } from "node:fs/promises";
import storedTrainers from "./fixtures/claim-game-track-trainers.json" with { type: "json" };

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };
const upcomingRaceDate = new Date(Date.now() + 2 * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Denver" });

const mahoning = {
  id: "driven",
  horseName: "Driven for Success",
  sex: "mare",
  age: 6,
  claimingPrice: 5000,
  claimingLabel: "CLAIM FOR $5,000",
  sire: "Cowtown Cat",
  dam: "Kimchi",
  damSire: "Langfuhr",
  pedigree: "Cowtown Cat × Kimchi, by Langfuhr",
  track: "Mahoning Valley",
  raceNumber: 5,
  raceDate: upcomingRaceDate,
  postTimeLocal: "2:07 PM",
  postTimeZone: "track local",
  trainer: "Jeffrey A. Radosevich",
  valueScore: 110,
  recordLine: "8 sts: 2-1-1",
};

const belmont = {
  id: "party",
  horseName: "Party In The Army",
  sex: "colt",
  age: 3,
  claimingPrice: 55000,
  claimingLabel: "CLAIM FOR $55,000 (OPTIONAL CLAIMING)",
  sire: "Army Mule",
  dam: "Party Like Grandma",
  damSire: "Desert Party",
  pedigree: "Army Mule × Party Like Grandma, by Desert Party",
  track: "Belmont Park",
  raceNumber: 9,
  raceDate: upcomingRaceDate,
  postTimeLocal: "3:40 PM",
  postTimeZone: "track local",
  trainer: "Jeremiah C. Englehart",
  valueScore: 119,
  ownBlackType: true,
  recordLine: "11 sts: 3-5-3",
};

const board = {
  standouts: [mahoning, belmont],
  tiers: [{ label: "Claiming entries", entries: [mahoning, belmont] }],
  totalEntries: 2,
};

function trainerRows(names: string[]) {
  return names.map((name) => ({
    name,
    phone: null,
    email: null,
    website: null,
    contactOnFile: false,
  }));
}

const belmontNames = storedTrainers["Belmont Park"];
const mahoningNames = storedTrainers["Mahoning Valley"];

const trainersByTrack: Record<string, { website: string | null; trainers: ReturnType<typeof trainerRows> }> = {
  "Mahoning Valley": {
    website: "https://www.pennentertainment.com/hollywood-mahoning/",
    trainers: trainerRows(mahoningNames),
  },
  "Belmont Park": {
    website: "https://www.nyra.com/belmont/",
    trainers: trainerRows(belmontNames),
  },
};

const watchlist = {
  watchlist: [{
    id: "watch-party",
    horseName: "Party In The Army",
    postTimeAlert: false,
    notes: "",
    entry: { ...belmont, status: "watching" },
  }],
};

async function install(page: Page, flagOn: boolean) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { claimGameTrackTrainers: flagOn } });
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
    if (path === "/api/claim-game/picks") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/claim-game/preferences") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/claim-game/board") return route.fulfill({ json: board });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: watchlist });
    if (path === "/api/claim-game/track-trainers") {
      if (!flagOn) return route.fulfill({ status: 404, json: { error: "Route not found.", code: "route_not_found" } });
      const track = url.searchParams.get("track") ?? "";
      const payload = trainersByTrack[track];
      if (!payload) return route.fulfill({ json: { track, website: null, trainers: [] } });
      return route.fulfill({ json: { track, ...payload } });
    }
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
}

async function saveShot(page: Page, file: string) {
  const dest = test.info().outputPath(file);
  const size = page.viewportSize() ?? { width: 1280, height: 900 };
  const last = page.locator(".cg-pick, .cg-target").last();
  if (await last.count()) await last.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, 0));
  const scrollHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: size.width, height: Math.max(size.height, scrollHeight) });
  await page.screenshot({ path: dest, fullPage: false });
  await page.setViewportSize(size);
  const artifacts = "/opt/cursor/artifacts";
  await mkdir(artifacts, { recursive: true }).catch(() => undefined);
  await copyFile(dest, `${artifacts}/${file}`).catch(() => undefined);
}

async function openBoard(page: Page) {
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  await expect(page.locator(".cg-pick-name").filter({ hasText: "Driven for Success" })).toBeVisible();
  await expect(page.locator(".cg-pick-name").filter({ hasText: "Party In The Army" })).toBeVisible();
}

test("a missing trainer flag keeps the compact trainer section off the board", async ({ page }) => {
  await install(page, false);
  await openBoard(page);
  await expect(page.locator(".cg-track-trainers")).toHaveCount(0);
});

test("signed-in Claim Game shows compact track trainers collapsed and expanded", async ({ page }) => {
  await install(page, true);
  await openBoard(page);
  expect(mahoningNames).toHaveLength(101);
  expect(belmontNames).toHaveLength(176);
  await expect(page.getByText(`Trainers at Mahoning Valley (${mahoningNames.length})`)).toBeVisible();
  await expect(page.getByText(`Trainers at Belmont Park (${belmontNames.length})`)).toBeVisible();
  await expect(page.locator(".cg-track-trainers[open]")).toHaveCount(0);
  await expect(page.locator(".cg-track-trainers-chevron").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Belmont Park website" })).toHaveAttribute("href", "https://www.nyra.com/belmont/");
  await expect(page.getByRole("link", { name: "Mahoning Valley website" })).toHaveAttribute("href", "https://www.pennentertainment.com/hollywood-mahoning/");

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await saveShot(page, `claim-game-track-trainers-row-collapsed-${width}.png`);
  }

  const belmontCard = page.locator(".cg-pick").filter({ hasText: "Party In The Army" });
  const collapsedHeight = (await belmontCard.boundingBox())?.height ?? 0;
  for (const summary of [`Trainers at Mahoning Valley (${mahoningNames.length})`, `Trainers at Belmont Park (${belmontNames.length})`]) {
    await page.locator(".cg-track-trainers summary").filter({ hasText: summary }).click();
  }
  const mahoningList = page.locator(".cg-pick").filter({ hasText: "Driven for Success" }).locator(".cg-track-trainers");
  const belmontList = page.locator(".cg-pick").filter({ hasText: "Party In The Army" }).locator(".cg-track-trainers");
  await expect(mahoningList.locator(".cg-track-trainer-name")).toHaveCount(mahoningNames.length);
  await expect(belmontList.locator(".cg-track-trainer-name")).toHaveCount(belmontNames.length);
  await expect(mahoningList.locator(".cg-track-trainer-name").first()).toHaveText(mahoningNames[0]);
  await expect(belmontList.locator(".cg-track-trainer-name").first()).toHaveText(belmontNames[0]);
  await expect(mahoningList.getByText("Jeffrey A Radosevich", { exact: true })).toHaveCount(1);
  await expect(belmontList.getByText("Jeremiah C Englehart", { exact: true })).toHaveCount(1);
  await expect(page.getByText(/Trainer 00\d/)).toHaveCount(0);
  await expect(belmontList.getByText("Contact info is not on file.")).toHaveCount(1);
  await expect(mahoningList.getByText("Contact info is not on file.")).toHaveCount(1);
  await expect(belmontList.getByPlaceholder("Search trainer names")).toBeVisible();
  await expect(belmontList.getByRole("button", { name: "Share / Copy Claim Request" }).first()).toBeVisible();
  const list = belmontCard.locator(".cg-track-trainers ul");
  const measureClip = () => list.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const names = [...node.querySelectorAll(".cg-track-trainer-name")];
    const partial = names.filter((name) => {
      const rect = name.getBoundingClientRect();
      const visible = Math.min(rect.bottom, box.bottom) - Math.max(rect.top, box.top);
      return visible > 1 && visible < rect.height - 1;
    });
    const fullyVisible = names.filter((name) => {
      const rect = name.getBoundingClientRect();
      return rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1;
    }).length;
    return {
      scroll: node.scrollHeight,
      client: node.clientHeight,
      overflowY: getComputedStyle(node).overflowY,
      touchAction: getComputedStyle(node).touchAction,
      partial: partial.length,
      fullyVisible,
    };
  });
  const scroll = await measureClip();
  expect(scroll.scroll).toBeGreaterThan(scroll.client + 20);
  expect(scroll.overflowY).toBe("scroll");
  expect(scroll.touchAction).toContain("pan-y");
  expect(scroll.partial).toBe(0);
  expect(scroll.fullyVisible).toBe(8);
  await expect(belmontList.locator(".cg-track-trainers-bar")).toBeVisible();
  await list.evaluate((node) => { node.scrollTop = 48; });
  expect(await list.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  await list.evaluate((node) => { node.scrollTop = 0; });
  await expect(belmontList.getByText("Scroll for more trainers")).toBeVisible();
  await expect(mahoningList.getByText("Scroll for more trainers")).toBeVisible();
  const expandedHeight = (await belmontCard.boundingBox())?.height ?? 0;
  expect(expandedHeight - collapsedHeight).toBeLessThan(920);

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const clip = await measureClip();
    expect(clip.partial).toBe(0);
    expect(clip.fullyVisible).toBe(8);
    await expect(belmontList.locator(".cg-track-trainers-bar")).toBeVisible();
    await expect(belmontList.getByText("Scroll for more trainers")).toBeVisible();
    await saveShot(page, `claim-game-track-trainers-row-expanded-${width}.png`);
  }

  await page.getByRole("switch", { name: "Dark mode" }).click();
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const clip = await measureClip();
    expect(clip.partial).toBe(0);
    expect(clip.fullyVisible).toBe(8);
    await expect(belmontList.locator(".cg-track-trainers-bar")).toBeVisible();
    await expect(belmontList.getByText("Scroll for more trainers")).toBeVisible();
    await saveShot(page, `claim-game-track-trainers-row-expanded-${width}-dark.png`);
  }

  for (const summary of [`Trainers at Mahoning Valley (${mahoningNames.length})`, `Trainers at Belmont Park (${belmontNames.length})`]) {
    await page.locator(".cg-track-trainers summary").filter({ hasText: summary }).click();
  }
  await expect(page.locator(".cg-track-trainers[open]")).toHaveCount(0);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await saveShot(page, `claim-game-track-trainers-row-collapsed-${width}-dark.png`);
  }

  await page.getByRole("switch", { name: "Dark mode" }).click();
  await page.getByRole("tab", { name: /My Targets/ }).click();
  await expect(page.getByRole("heading", { name: "My Targets" })).toBeVisible();
  await expect(page.locator(".cg-target").getByText(`Trainers at Belmont Park (${belmontNames.length})`)).toBeVisible();
  await expect(page.locator(".cg-target").getByRole("link", { name: "Belmont Park website" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await saveShot(page, "claim-game-track-trainers-row-targets-1280.png");
});
