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

const TIMEOUT_HORSE_ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJMYXRlIFByb2ZpbGUiLCJicmVlZCI6IlRob3JvdWdoYnJlZCIsInRyYWluZXIiOiJTYW1wbGUgVHJhaW5lciIsInN0YXJ0cyI6OCwid2lucyI6MiwicGxhY2VzIjoxLCJsb2ciOjh9";

const lateShare = {
  id: TIMEOUT_HORSE_ID,
  name: "Late Profile",
  source: "race_data",
  breed: "Thoroughbred",
  trainer: "Sample Trainer",
  starts: 8,
  wins: 2,
  places: 1,
  shows: 1,
  earnings: 42000,
  statsWindow: "career",
  code: "gallops",
  careerStats: { starts: 8, wins: 2, places: 1, shows: 1, earningsUsd: 42000 },
};

const lateHistory = {
  code: "gallops",
  name: "Late Profile",
  statsWindow: "career",
  careerStats: { starts: 8, wins: 2, places: 1, shows: 1, earningsUsd: 42000 },
  historyRefreshing: true,
  profileRefreshing: true,
  profile: {
    trainer: "Sample Trainer",
    refreshing: true,
    career: { starts: 8, wins: 2, places: 1, shows: 1, earnings: 42000 },
    surfaceSplits: [],
    yearStats: [],
    jockeys: [],
    workouts: [],
    pedigree: [],
    family: { siblings: [], summary: "Late Profile is by Sample Sire." },
  },
  races: [
    { date: "2026-12-07", track: "Parx", raceNumber: 4, status: "finished", finishPosition: 1, fieldSize: 7, raceClass: "CLAIMING", trainer: "Sample Trainer", surface: "dirt" },
  ],
};

test("SB-064 refreshing history that later loads usable data does not keep the stored-profile timeout warning", async ({ page }) => {
  test.setTimeout(45_000);
  await mkdir(SHOTS, { recursive: true });
  let historyCalls = 0;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === "/api/features") return route.fulfill({ json: { horsePageHistory1223: true } });
    if (path === `/api/public/horses/${TIMEOUT_HORSE_ID}/share`) return route.fulfill({ json: lateShare });
    if (path === "/api/public/racing-horses/history") {
      historyCalls += 1;
      if (historyCalls === 1) await new Promise((resolve) => setTimeout(resolve, 800));
      return route.fulfill({ json: lateHistory });
    }
    if (path.endsWith("/claim-value")) return route.fulfill({ json: { stored: false, entries: [] } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  const started = Date.now();
  await page.goto(`/h/${TIMEOUT_HORSE_ID}`);
  await expect(page.getByRole("heading", { name: "Late Profile" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Horse profile" }).locator(".ph-fact").filter({ hasText: /^Career/ }).locator("strong")).toHaveText("8: 2-1-1");
  await expect.poll(() => historyCalls, { timeout: 10_000 }).toBeGreaterThanOrEqual(8);
  await expect(page.getByText("Stored profile update is taking too long")).toHaveCount(0);
  const remain = 16_000 - (Date.now() - started);
  if (remain > 0) await page.waitForTimeout(remain);
  await expect(page.getByText("Stored profile update is taking too long")).toHaveCount(0);
  await expect(page.getByText("This is taking too long to load.")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Horse profile" }).locator(".ph-fact").filter({ hasText: /^Career/ }).locator("strong")).toHaveText("8: 2-1-1");
  await page.screenshot({ path: `${SHOTS}/sb-064-timeout-cleared-1280.png`, fullPage: true, animations: "disabled" });
});

const FLASH_HORSE_ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJGbGFzaCBDaGVjayIsImJyZWVkIjoiVGhvcm91Z2hicmVkIiwidHJhaW5lciI6IlNhbXBsZSBUcmFpbmVyIiwic3RhcnRzIjo0LCJ3aW5zIjoxLCJwbGFjZXMiOjEsImxvZyI6NH0";

const flashMember = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "rita",
  displayName: "Rita Fan",
  role: "member",
};

test("SB-064 delayed race history never flashes the empty finished-races message", async ({ page }) => {
  test.setTimeout(45_000);
  await mkdir(SHOTS, { recursive: true });
  let releaseHistory: (() => void) | undefined;
  const historyGate = new Promise<void>((resolve) => {
    releaseHistory = resolve;
  });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.theme", "light");
  });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return route.fulfill({ json: { user: flashMember } });
    }
    if (path === "/api/features") return route.fulfill({ json: { horsePageHistory1223: true, communityHorseProfile1223: "on" } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [] } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air" } });
    if (path === `/api/public/horses/${FLASH_HORSE_ID}/share`) {
      return route.fulfill({
        json: {
          id: FLASH_HORSE_ID,
          name: "Flash Check",
          source: "race_data",
          breed: "Thoroughbred",
          trainer: "Sample Trainer",
          sire: "Into Mischief",
          dam: "Open Gate",
          starts: 4,
          wins: 1,
          places: 1,
          code: "gallops",
          careerStats: { starts: 4, wins: 1, earningsUsd: 18000 },
        },
      });
    }
    if (path.endsWith("/claim-value")) return route.fulfill({ json: { stored: false } });
    if (path === "/api/public/racing-horses/history") {
      await historyGate;
      return route.fulfill({
        json: {
          statsWindow: "career",
          careerStats: { starts: 4, wins: 1, earningsUsd: 18000 },
          races: [
            { date: "2026-11-02", track: "Churchill Downs", raceNumber: 4, finish: 1, fieldSize: 8, distance: "6.5f", surface: "dirt", raceClass: "Allowance", purse: 90000, earningsUsd: 54000 },
          ],
        },
      });
    }
    if (path === "/api/my-racing/virtual/state") return route.fulfill({ json: { added: false, id: null } });
    if (path === "/api/public/stallions/by-name") {
      return route.fulfill({ json: { name: new URL(route.request().url()).searchParams.get("name") ?? "", listed: false, stallion: null, matches: [] } });
    }
    if (path === "/api/public/stallions") return route.fulfill({ json: { stallions: [], total: 0, page: 0, more: false } });
    if (path === "/api/tv/workouts") return route.fulfill({ json: { workouts: [] } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/h/${FLASH_HORSE_ID}`);
  await expect(page.getByRole("heading", { name: "Flash Check" })).toBeVisible();
  await expect(page.getByText("Loading race history…")).toBeVisible();
  await expect(page.getByText("No finished races are on the public record")).toHaveCount(0);
  await page.waitForTimeout(400);
  await expect(page.getByText("No finished races are on the public record")).toHaveCount(0);
  releaseHistory?.();
  await expect(page.locator(".cm-table")).toContainText("Churchill Downs");
  await expect(page.getByText("No finished races are on the public record")).toHaveCount(0);
  await expect(page.getByText("Loading race history…")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/sb-064-race-history-loaded-1280.png`, fullPage: true, animations: "disabled" });
});
