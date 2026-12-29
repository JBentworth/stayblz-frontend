/**
 * Claim Game day windows and pool-relative Value Meter. Fixture horses only.
 */
import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

function horse(partial: Record<string, unknown>) {
  return {
    track: "Oaklawn Park",
    raceNumber: 5,
    raceDate: "2026-12-25",
    claimingPrice: 10000,
    claimingLabel: "CLAIM FOR $10,000",
    sex: "F",
    age: 4,
    whySummary: "Entered for a claiming tag.",
    ...partial,
  };
}

const todayHorse = horse({
  id: "today-1",
  horseName: "Today Standout",
  raceDate: "2026-12-25",
  relativeValueScore: 97,
  percentile: 97.4,
  topPercent: 3,
  valueTier: 5,
  valueTierLabel: "Rare Standout",
  valueTierPhrase: "Top 3% of this week's pool",
});

const tomorrowHorse = horse({
  id: "tomorrow-1",
  horseName: "Tomorrow Value",
  raceDate: "2026-12-26",
  relativeValueScore: 88,
  percentile: 88.1,
  topPercent: 12,
  valueTier: 4,
  valueTierLabel: "Strong Value",
  valueTierPhrase: "Top 12% of this week's pool",
});

const weekHorses = [
  todayHorse,
  tomorrowHorse,
  horse({
    id: "week-3",
    horseName: "Solid Week Horse",
    raceDate: "2026-12-27",
    relativeValueScore: 72,
    valueTier: 3,
    valueTierLabel: "Solid Value",
    valueTierPhrase: "Top 28% of this week's pool",
  }),
  horse({
    id: "week-2",
    horseName: "Playable Week Horse",
    raceDate: "2026-12-28",
    relativeValueScore: 49,
    valueTier: 2,
    valueTierLabel: "Playable",
    valueTierPhrase: "Top 51% of this week's pool",
  }),
  horse({
    id: "week-1",
    horseName: "Watchlist Week Horse",
    raceDate: "2026-12-29",
    relativeValueScore: 20,
    valueTier: 1,
    valueTierLabel: "Watchlist",
    valueTierPhrase: "Top 80% of this week's pool",
  }),
];

function windowsPayload(window: string, extra: Record<string, unknown> = {}) {
  const todayEmpty = extra.todayPickCount === 0;
  const picks = window === "tomorrow" ? [tomorrowHorse] : window === "week" ? weekHorses : todayEmpty ? [] : [todayHorse];
  return {
    window,
    windowStart: window === "tomorrow" ? "2026-12-26" : "2026-12-25",
    windowEnd: window === "week" ? "2026-12-31" : window === "tomorrow" ? "2026-12-26" : "2026-12-25",
    weekStart: "2026-12-25",
    weekEnd: "2026-12-31",
    windowDays: 7,
    poolSize: 186,
    windowPoolSize: window === "today" ? 24 : window === "tomorrow" ? 31 : 186,
    evaluatedDates: window === "week" ? ["2026-12-25", "2026-12-26"] : [window === "tomorrow" ? "2026-12-26" : "2026-12-25"],
    nextActiveRacingDate: todayEmpty ? "2026-12-26" : null,
    todayPickCount: todayEmpty ? 0 : 1,
    tomorrowPickCount: 1,
    weekPickCount: 5,
    windows: {
      today: { start: "2026-12-25", end: "2026-12-25", pickCount: todayEmpty ? 0 : 1, poolSize: 24, dates: todayEmpty ? [] : ["2026-12-25"] },
      tomorrow: { start: "2026-12-26", end: "2026-12-26", pickCount: 1, poolSize: 31, dates: ["2026-12-26"] },
      week: { start: "2026-12-25", end: "2026-12-31", pickCount: 5, poolSize: 186, dates: ["2026-12-25", "2026-12-26"] },
    },
    picks,
    nearMisses: [],
    updatedAt: "2026-12-25T18:00:00.000Z",
    emptyReason: todayEmpty && window === "today" ? "No upcoming claiming horses are in this window." : "",
    ...extra,
    picks: extra.picks ?? picks,
  };
}

async function install(
  page: Page,
  options: { legacy?: boolean; todayEmpty?: boolean } = {},
) {
  const pickQueries: string[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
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
      pickQueries.push(url.search);
      if (options.legacy) {
        return route.fulfill({
          json: {
            weekStart: "2026-12-25",
            weekEnd: "2026-12-31",
            picks: [horse({ id: "legacy-1", horseName: "Legacy Horse" })],
            nearMisses: [],
          },
        });
      }
      const window = url.searchParams.get("window") || "week";
      return route.fulfill({ json: windowsPayload(window, options.todayEmpty ? { todayPickCount: 0 } : {}) });
    }
    if (path === "/api/claim-game/board") return route.fulfill({ json: { tiers: [], totalEntries: 0 } });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { watchlist: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
  return { pickQueries };
}

async function noOverflow(page: Page, width: number) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `no horizontal overflow at ${width}`).toBeLessThanOrEqual(1);
}

async function dismissOrbWelcome(page: Page) {
  const dismiss = page.getByRole("button", { name: "Dismiss" });
  if (await dismiss.count()) await dismiss.first().click();
}

test("Today, Tomorrow, and This Week switch picks and send window=", async ({ page }) => {
  const api = await install(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "This Week (5)" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Solid Week Horse")).toBeVisible();
  expect(api.pickQueries.some((query) => query.includes("window=week"))).toBe(true);

  await page.getByRole("tab", { name: "Today (1)" }).click();
  await expect(page.getByText("Today Standout")).toBeVisible();
  expect(api.pickQueries.some((query) => query.includes("window=today"))).toBe(true);

  await page.getByRole("tab", { name: "Tomorrow (1)" }).click();
  await expect(page.getByText("Tomorrow Value")).toBeVisible();
  await expect(page.getByText("Today Standout")).toHaveCount(0);
  expect(api.pickQueries.some((query) => query.includes("window=tomorrow"))).toBe(true);

  await page.getByRole("tab", { name: "This Week (5)" }).click();
  await expect(page.getByText("Solid Week Horse")).toBeVisible();
  await expect(page.getByText("Watchlist Week Horse")).toBeVisible();
  expect(api.pickQueries.some((query) => query.includes("window=week"))).toBe(true);
});

test("empty today falls back to this week's picks and names the week range", async ({ page }) => {
  await install(page, { todayEmpty: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await expect(page.getByRole("tab", { name: "Today (0)" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("No races today — showing this week's picks")).toBeVisible();
  await expect(page.getByText("Dec 25 – Dec 31")).toBeVisible();
  await expect(page.getByText("Solid Week Horse")).toBeVisible();
  await expect(page.locator(".cg-picks-week")).not.toHaveText(/^Dec 25$/);
  await noOverflow(page, 390);

  await page.getByRole("tab", { name: "Tomorrow (1)" }).click();
  await expect(page.getByText("Tomorrow Value")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Tomorrow (1)" })).toHaveAttribute("aria-selected", "true");
});

test("Stayblz Score renders all five tiers without overflow at 390px", async ({ page }) => {
  await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await page.getByRole("tab", { name: "This Week (5)" }).click();
  await expect(page.locator(".ss-card")).toHaveCount(5);
  await expect(page.locator(".ss-card.is-tier-5")).toContainText("Stayblz Score");
  await expect(page.locator(".ss-card.is-tier-5")).toContainText("Rare Standout");
  await expect(page.locator(".ss-card.is-tier-5")).toContainText("Top 3% of this week's pool");
  await expect(page.locator(".ss-card.is-tier-4")).toContainText("Strong Value");
  await expect(page.locator(".ss-card.is-tier-3")).toContainText("Solid Value");
  await expect(page.locator(".ss-card.is-tier-2")).toContainText("Playable");
  await expect(page.locator(".ss-card.is-tier-1")).toContainText("Watchlist");
  await expect(page.locator(".ss-card.is-tier-5 .ss-seg.is-on")).toHaveCount(5);
  await expect(page.locator(".ss-card.is-tier-1 .ss-seg.is-on")).toHaveCount(1);
  await dismissOrbWelcome(page);
  await expect(page.locator(".ss-card.is-tier-5")).toBeVisible();
  await noOverflow(page, 390);
  await page.setViewportSize({ width: 1280, height: 900 });
  await noOverflow(page, 1280);
});

test("Claim Game Stayblz Score shows letter grades and hides empty Not on file boxes", async ({ page }) => {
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
        json: windowsPayload("today", {
          picks: [horse({
            id: "seven-1",
            horseName: "Lucky Heiress",
            sex: "Filly",
            stayblzScore: 78,
            valueTier: 4,
            valueTierLabel: "Strong",
            dataConfidence: "medium",
            factorsOnFile: 6,
            factorsTotalCount: 7,
            sexTrackLabel: "Fillies & Mares",
            claimingTagBasis: "Scored against the $10,000 tag",
            scoreBreakdown: {
              factorsTotalCount: 7,
              factorsAvailableCount: 6,
              factors: [
                { key: "earningsStartVsTag", displayValue: "1.8× tag", tier: "strong", score: 16, maxWeight: 20 },
                { key: "formSoundnessWear", displayValue: "Recent 2nd", tier: "good", score: 11, maxWeight: 15 },
                { key: "consistencyItm", displayValue: "48% ITM", tier: "good", score: 9, maxWeight: 15 },
                { key: "ownBlackType", displayValue: "G3 placed", tier: "good", score: 8, maxWeight: 15 },
                { key: "femaleFamily", displayValue: "", tier: "unavailable" },
                { key: "sireCommercialAppeal", displayValue: "$80,000 sire", tier: "strong", score: 10, maxWeight: 10 },
                { key: "salesHistoryVsTag", displayValue: "$45,000 yearling", tier: "neutral", score: 6, maxWeight: 10 },
              ],
            },
          })],
        }),
      });
    }
    if (path === "/api/claim-game/board") return route.fulfill({ json: { tiers: [], totalEntries: 0 } });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { watchlist: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/claim-game");
  const card = page.locator(".cg-pick").filter({ hasText: "Lucky Heiress" });
  await expect(card.getByText("Stayblz Score")).toBeVisible();
  await expect(card.getByText("78 / 100")).toBeVisible();
  await expect(card.getByText("Strong", { exact: true })).toBeVisible();
  await expect(card.locator(".cg-overall-grade")).toHaveText("B+");
  await expect(card.getByText(/Based on \d+ categor/)).toBeVisible();
  await expect(card.locator(".ss-track")).toHaveText("Fillies & Mares");
  await expect(card.getByText("Not on file (neutral)")).toHaveCount(0);
  await expect(card.getByText("0 of 7 factors on file")).toHaveCount(0);
  await expect(card.getByText("Claim Value")).toBeVisible();
  await noOverflow(page, 1280);
  await page.setViewportSize({ width: 390, height: 844 });
  await noOverflow(page, 390);
});

test("older picks payloads without window fields still render", async ({ page }) => {
  const api = await install(page, { legacy: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await expect(page.getByText("Legacy Horse")).toBeVisible();
  await expect(page.getByRole("tablist", { name: "Pick day" })).toHaveCount(0);
  await expect(page.locator(".ss-card")).toHaveCount(0);
  expect(api.pickQueries.some((query) => query.includes("window=week"))).toBe(true);
  await noOverflow(page, 390);
});
