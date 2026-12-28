import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJCZXN0c3VnYXJkYWRkeWV2ZXIiLCJicmVlZCI6IlRob3JvdWdoYnJlZCIsInRyYWluZXIiOiJNaWd1ZWwgUGVuYWxvemEiLCJzdGFydHMiOjI2LCJ3aW5zIjo2LCJwbGFjZXMiOjQsImxvZyI6MjZ9";

const share = {
  id: ID,
  name: "Bestsugardaddyever",
  source: "race_data",
  breed: "Thoroughbred",
  trainer: "Miguel Penaloza",
  sire: "Blofeld",
  dam: "Best Mom Ever",
  starts: 26,
  wins: 6,
  places: 4,
  shows: 5,
  earnings: 297628,
  statsWindow: "career",
  code: "gallops",
  careerStats: { starts: 26, wins: 6, places: 4, shows: 5, earningsUsd: 297628 },
};

const history = {
  code: "gallops",
  name: "Bestsugardaddyever",
  trainer: "Miguel Penaloza",
  statsWindow: "career",
  careerStats: { starts: 26, wins: 6, places: 4, shows: 5, earningsUsd: 297628 },
  profile: {
    trainer: "Jamie Ness",
    career: { starts: 24, wins: 6, places: 4, shows: 5, earnings: 297628 },
    surfaceSplits: [
      { label: "DIRT", starts: 13, wins: 4, places: 3, shows: 2 },
      { label: "dirt", starts: 8, wins: 1, places: 1, shows: 3 },
      { label: "TURF", starts: 1, wins: 0, places: 0, shows: 0 },
    ],
    yearStats: [],
    jockeys: [],
    workouts: [],
    pedigree: [],
    family: {
      siblings: [],
      summary: "Bestsugardaddyever is by Blofeld out of Best Mom Ever. Stored career: 24 starts, 6-4-5, $297,628.",
    },
  },
  races: [
    { date: "2026-12-24", track: "Parx", raceNumber: 1, status: "entered", fieldSize: 9, raceClass: "CLAIMING", trainer: "Miguel Penaloza" },
    { date: "2026-12-07", track: "Parx", raceNumber: 4, status: "finished", finishPosition: 4, fieldSize: 7, raceClass: "CLAIMING", trainer: "Miguel Penaloza", surface: null, chart: { surface: "dirt" } },
    { date: "2026-11-19", track: "Parx", raceNumber: 4, status: "finished", finishPosition: 4, fieldSize: 6, raceClass: null, raceType: null, claimingPrice: 5000, trainer: null, surface: null },
  ],
};

async function mock(page: Page, opts: { hangHistory?: boolean; hangFeatures?: boolean; signedIn?: boolean } = {}) {
  await page.addInitScript((signedIn) => {
    localStorage.setItem("stayblz.theme", "light");
    if (signedIn) localStorage.setItem("stayblz.session", "1");
  }, !!opts.signedIn);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") {
      if (opts.signedIn) {
        return route.fulfill({
          json: {
            user: {
              id: "11111111-1111-4111-8111-111111111111",
              username: "rita",
              displayName: "Rita Fan",
              role: "member",
            },
          },
        });
      }
      return route.fulfill({ status: 401, json: { error: "Sign in" } });
    }
    if (path === "/api/features") {
      if (opts.hangFeatures) return;
      return route.fulfill({ json: { horsePageHistory1223: true, communityHorseProfile1223: opts.signedIn ? "on" : false } });
    }
    if (path === `/api/public/horses/${ID}/share`) return route.fulfill({ json: share });
    if (path === "/api/public/racing-horses/history") {
      if (opts.hangHistory) return;
      return route.fulfill({ json: history });
    }
    if (path.endsWith("/claim-value")) return route.fulfill({ json: { stored: false, entries: [] } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

test("SB-032/033/034/037 horse profile keeps career, trainer, surfaces, and class consistent", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Bestsugardaddyever" })).toBeVisible();
  const stats = page.locator(".ph-stats");
  await expect(stats.locator("div").filter({ hasText: "Starts" }).locator("dd")).toHaveText("26");
  await expect(page.getByRole("article", { name: "Bestsugardaddyever" }).getByText("Trainer Miguel Penaloza")).toBeVisible();
  const facts = page.locator(".ph-profile-facts");
  await expect(facts.getByText("Trainer").locator("..").locator("strong")).toHaveText("Miguel Penaloza");
  await expect(facts.getByText("Jamie Ness")).toHaveCount(0);
  await expect(facts.locator(".ph-fact").filter({ hasText: /^Career/ }).locator("strong")).toHaveText("26: 6-4-5");
  await expect(facts.getByText("Career: 26 starts, 6-4-5, $297,628")).toBeVisible();
  await expect(facts.getByText("Stored career: 24 starts")).toHaveCount(0);
  const surfaces = facts.locator("h3", { hasText: "Surface and going" }).locator("..").locator("tbody tr");
  await expect(surfaces).toHaveCount(2);
  await expect(surfaces.nth(0).locator("td").nth(0)).toHaveText("Dirt");
  await expect(surfaces.nth(0).locator("td").nth(1)).toHaveText("21");
  await expect(page.getByText("Race 4 / Race 4")).toHaveCount(0);
  await expect(page.getByText("Claiming").first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/horse-profile-qa-1280.png`, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(stats.locator("div").filter({ hasText: "Starts" }).locator("dd")).toHaveText("26");
  await page.screenshot({ path: `${SHOTS}/horse-profile-qa-390.png`, fullPage: true, animations: "disabled" });
});

test("SB-037 signed-in community history does not repeat Race 4 as the class", async ({ page }) => {
  await mock(page, { signedIn: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Bestsugardaddyever" })).toBeVisible();
  await expect(page.getByText("26 starts on the public racing record")).toBeVisible();
  await expect(page.locator("#horse-details").getByText("Miguel Penaloza")).toBeVisible();
  const november = page.locator("tr").filter({ hasText: "Nov 19, 26" });
  await expect(november.getByText("Claiming")).toBeVisible();
  await expect(november.getByText("Race 4")).toBeVisible();
  await expect(november.getByText("Race 4", { exact: true })).toHaveCount(1);
  const facts = page.getByRole("region", { name: "Horse profile" });
  await expect(facts).toContainText("Miguel Penaloza");
  await expect(facts).not.toContainText("Jamie Ness");
  await expect(facts).toContainText("Dirt");
  await expect(facts).toContainText("21");
});

test("SB-035 a hung history load keeps the horse on screen and offers Try again", async ({ page }) => {
  test.setTimeout(45_000);
  await mock(page, { hangHistory: true });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Bestsugardaddyever" })).toBeVisible();
  await expect(page.getByText("Loading this horse…")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Horse profile" }).getByRole("alert")).toContainText("This is taking too long to load.", { timeout: 20_000 });
  await expect(page.getByRole("region", { name: "Horse profile" }).getByRole("button", { name: "Try again" })).toBeVisible();
});

test("SB-035 a signed-in horse page does not wait on a hung features check", async ({ page }) => {
  await mock(page, { signedIn: true, hangFeatures: true });
  await page.goto(`/h/${ID}`);
  await expect(page.getByRole("heading", { name: "Bestsugardaddyever" })).toBeVisible({ timeout: 5_000 });
  await expect(page.getByText("Loading this horse…")).toHaveCount(0);
});
