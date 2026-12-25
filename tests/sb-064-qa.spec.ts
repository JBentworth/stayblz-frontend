/**
 * SB-064: Top 20 prose initials, condition-only surfaces, and scratch-free start counts.
 */
import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };
const HORSE_ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJTY3JhdGNoIENvdW50ZXIiLCJicmVlZCI6IlRob3JvdWdoYnJlZCIsInRyYWluZXIiOiJTYW1wbGUgVHJhaW5lciIsInN0YXJ0cyI6MTYsIndpbnMiOjQsInBsYWNlcyI6MiwibG9nIjoxN30";

const finishedRaces = Array.from({ length: 16 }, (_, index) => ({
  date: index === 0 ? "2026-12-18" : `2026-11-${String((index % 28) + 1).padStart(2, "0")}`,
  track: "Parx",
  raceNumber: (index % 9) + 1,
  finish: index < 4 ? 1 : 4,
  fieldSize: 8,
  distance: "6 furlongs",
  surface: index === 0 ? "Good" : "dirt",
  condition: index === 0 ? undefined : "Fast",
  raceClass: "Claiming",
}));

async function mockClaimGame(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true } });
    }
    if (path === "/api/claim-game/status") {
      return route.fulfill({ json: { available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false } });
    }
    if (path === "/api/claim-game/preferences") {
      return route.fulfill({ json: { rules: { allowedSexes: ["colt_horse", "filly_mare", "gelding"], blackType: "any", maxStarts: null, maxClaimPrice: null, maxAge: null } } });
    }
    if (path === "/api/claim-game/picks") {
      return route.fulfill({
        json: {
          window: "today",
          weekStart: "2026-12-25",
          weekEnd: "2026-12-31",
          picks: [
            {
              id: "elba-1",
              horseName: "Elba Runner",
              track: "Oaklawn Park",
              raceNumber: 5,
              raceDate: "2026-12-25",
              claimingPrice: 10000,
              surface: "Dirt",
              whySummary: "Elba I. is entered in the next claiming race.",
            },
          ],
          nearMisses: [],
        },
      });
    }
    if (path === "/api/claim-game/board") return route.fulfill({ json: { tiers: [], totalEntries: 0 } });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { watchlist: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
}

async function mockHorse(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === "/api/features") return route.fulfill({ json: { horsePageHistory1223: true } });
    if (path === `/api/public/horses/${HORSE_ID}/share`) {
      return route.fulfill({
        json: {
          id: HORSE_ID,
          name: "Scratch Counter",
          source: "race_data",
          breed: "Thoroughbred",
          trainer: "Sample Trainer",
          starts: 16,
          wins: 4,
          places: 2,
          earnings: 120000,
          statsWindow: "career",
          code: "gallops",
          careerStats: { starts: 16, wins: 4, places: 2, shows: 3, earningsUsd: 120000 },
        },
      });
    }
    if (path === "/api/public/racing-horses/history") {
      return route.fulfill({
        json: {
          code: "gallops",
          name: "Scratch Counter",
          statsWindow: "career",
          careerStats: { starts: 16, wins: 4, places: 2, shows: 3, earningsUsd: 120000 },
          profile: { career: { starts: 16, wins: 4, places: 2, shows: 3, earnings: 120000 } },
          upcoming: {
            status: "entered",
            track: "Parx",
            raceNumber: 3,
            distance: "6 furlongs",
            surface: "Good",
            date: "2026-12-26",
          },
          races: [{ date: "2026-12-20", track: "Parx", raceNumber: 5, status: "scratched", fieldSize: 8 }, ...finishedRaces],
        },
      });
    }
    if (path.endsWith("/claim-value")) return route.fulfill({ json: { stored: false, entries: [] } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

test("SB-064 Top 20 prose keeps Elba I. is entered lowercase after the initial", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mockClaimGame(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/claim-game");
  await expect(page.getByText("Elba Runner")).toBeVisible();
  await expect(page.getByText("Elba I. is entered in the next claiming race.", { exact: true })).toBeVisible();
  await expect(page.locator(".cg-why-copy").filter({ hasText: /Elba I\. Is entered/ })).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/sb-064-picks-1280.png`, fullPage: true, animations: "disabled" });
});

test("SB-064 horse history skips Surface Good and counts 16 finished starts beside a scratch", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mockHorse(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/h/${HORSE_ID}`);
  await expect(page.getByRole("heading", { name: "Scratch Counter" })).toBeVisible();
  await expect(page.locator(".ph-stats div").filter({ hasText: "Starts" }).locator("dd")).toHaveText("16");
  await expect(page.getByText("Stored profile lists 16 starts. The public racing record shows 17.")).toHaveCount(0);
  await expect(page.locator(".ph-history-count")).toHaveText("16 starts");
  await expect(page.getByText("Scratched").first()).toBeVisible();
  await expect(page.getByText("Surface Good")).toHaveCount(0);
  await expect(page.getByText("6f · Good").first()).toBeVisible();
  await expect(page.getByText("6f Dirt · Fast").first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/sb-064-horse-1280.png`, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".ph-history-count")).toHaveText("16 starts");
  await expect(page.locator(".ph-rh-card").filter({ hasText: "Scratched" }).first()).toBeVisible();
  await expect(page.getByText("Surface Good")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/sb-064-horse-390.png`, fullPage: true, animations: "disabled" });
});
