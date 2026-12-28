/**
 * Claim Game regression: never land on an empty day window on initial load,
 * and always provide one-tap recovery + closest picks when a user taps a 0-match view.
 */
import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

function horse(partial: Record<string, unknown>) {
  return {
    track: "Oaklawn Park",
    raceNumber: 4,
    raceDate: "2026-12-27",
    claimingPrice: 12500,
    claimingLabel: "CLAIM FOR $12,500",
    sex: "F",
    age: 4,
    ownBlackType: true,
    ownBlackTypeText: "G3 placed",
    whySummary: "Strong claiming value.",
    ...partial,
  };
}

const todayOptional = horse({
  id: "today-opt-1",
  horseName: "Today Optional Queen",
  raceDate: "2026-12-27",
  isOptionalClaiming: true,
  claimingLabel: "OPT CLM $12,500",
});

const tomorrowNearMiss = horse({
  id: "tmrw-near-1",
  horseName: "Tomorrow Near Filly",
  raceDate: "2026-12-28",
  ownBlackType: false,
  ownBlackTypeText: "",
  damBlackType: true,
  firstDamText: "Dam won G2 Stakes",
  matchType: "closest",
  missedRules: ["No own black type"],
});

const weekPick = horse({
  id: "week-pick-1",
  horseName: "Week Standout Filly",
  raceDate: "2026-12-30",
});

async function install(
  page: Page,
  options: { todayCount?: number; tomorrowCount?: number; weekCount?: number } = {},
) {
  const todayCount = options.todayCount ?? 1;
  const tomorrowCount = options.tomorrowCount ?? 0;
  const weekCount = options.weekCount ?? 8;
  let savedRules: Record<string, unknown> = {
    allowedSexes: ["colt_horse", "filly_mare"],
    blackType: "own_only",
    maxStarts: null,
    maxClaimPrice: null,
    maxAge: null,
  };

  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true } });
    }
    if (path === "/api/claim-game/status") {
      return route.fulfill({ json: { available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false } });
    }
    if (path === "/api/claim-game/preferences") {
      if (req.method() === "PUT" || req.method() === "PATCH" || req.method() === "POST") {
        const body = req.postDataJSON() as Record<string, unknown> | null;
        if (body) savedRules = { ...savedRules, ...((body.rules as Record<string, unknown> | undefined) ?? body) };
      }
      return route.fulfill({ json: { rules: savedRules } });
    }
    if (path === "/api/claim-game/picks") {
      const win = url.searchParams.get("window") || "today";
      const relaxed = savedRules.blackType !== "own_only";
      const effTomorrowCount = relaxed ? 1 : tomorrowCount;
      const picks =
        win === "today"
          ? (todayCount > 0 ? [todayOptional] : [])
          : win === "tomorrow"
            ? (effTomorrowCount > 0 ? [{ ...tomorrowNearMiss, matchType: "exact", missedRules: [] }] : [])
            : [todayOptional, weekPick];
      const nearMisses = win === "tomorrow" && effTomorrowCount === 0 ? [tomorrowNearMiss] : [];
      return route.fulfill({
        json: {
          window: win,
          windowStart: win === "tomorrow" ? "2026-12-28" : "2026-12-27",
          windowEnd: win === "week" ? "2027-01-02" : win === "tomorrow" ? "2026-12-28" : "2026-12-27",
          weekStart: "2026-12-27",
          weekEnd: "2027-01-02",
          windowDays: 7,
          todayPickCount: todayCount,
          tomorrowPickCount: effTomorrowCount,
          weekPickCount: weekCount,
          windows: {
            today: { start: "2026-12-27", end: "2026-12-27", pickCount: todayCount, poolSize: 12, dates: ["2026-12-27"] },
            tomorrow: { start: "2026-12-28", end: "2026-12-28", pickCount: effTomorrowCount, poolSize: 9, dates: ["2026-12-28"] },
            week: { start: "2026-12-27", end: "2027-01-02", pickCount: weekCount, poolSize: 80, dates: ["2026-12-27", "2026-12-30"] },
          },
          picks,
          nearMisses,
          rulesSummary: {
            exactMatchCount: picks.length,
            closestMatchCount: nearMisses.length,
            mostRestrictiveRule: relaxed
              ? null
              : {
                  key: "blackType",
                  label: "Own black-type only",
                  blockedCount: 9,
                  suggestion: "Relaxing 'Own black-type only' opens up more picks.",
                },
          },
          updatedAt: "2026-12-27T14:36:00.000Z",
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

test("initial load with empty ?window=tomorrow switches to a non-empty window", async ({ page }) => {
  await install(page, { todayCount: 1, tomorrowCount: 0, weekCount: 8 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game?window=tomorrow");
  await expect(page.getByRole("tab", { name: "Today (1)" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Today Optional Queen")).toBeVisible();

  await install(page, { todayCount: 0, tomorrowCount: 0, weekCount: 8 });
  await page.goto("/claim-game?window=tomorrow");
  await expect(page.getByRole("tab", { name: "This Week (8)" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Week Standout Filly")).toBeVisible();
});

test("manual tap on Tomorrow (0) offers one-tap recovery and immediate Closest picks", async ({ page }) => {
  await install(page, { todayCount: 1, tomorrowCount: 0, weekCount: 8 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await expect(page.getByText("Today Optional Queen")).toBeVisible();

  await page.getByRole("tab", { name: "Tomorrow (0)" }).click();
  await expect(page.getByRole("tab", { name: "Tomorrow (0)" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "View This Week (8)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "View Today (1)" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Relax .Own black-type only./ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Loosen Own black-type only" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Closest picks (outside your Scout Rules)" })).toBeVisible();
  await expect(page.getByText("Tomorrow Near Filly")).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await page.getByRole("button", { name: "View This Week (8)" }).click();
  await expect(page.getByRole("tab", { name: "This Week (8)" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Week Standout Filly")).toBeVisible();

  await page.getByRole("tab", { name: "Tomorrow (0)" }).click();
  await page.getByRole("button", { name: /Relax .Own black-type only./ }).click();
  await expect(page.getByRole("tab", { name: "Tomorrow (1)" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Tomorrow Near Filly")).toBeVisible();
});

test("Straight claiming filtering out all picks offers one-tap Show All claiming", async ({ page }) => {
  await install(page, { todayCount: 1, tomorrowCount: 0, weekCount: 8 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await expect(page.getByText("Today Optional Queen")).toBeVisible();

  await page.getByText("Straight claiming", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "No straight claiming picks here" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Show All claiming (1)" })).toBeVisible();

  await page.getByRole("button", { name: "Show All claiming (1)" }).click();
  await expect(page.getByText("Today Optional Queen")).toBeVisible();
});
