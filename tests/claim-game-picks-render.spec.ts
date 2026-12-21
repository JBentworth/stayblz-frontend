/**
 * Claim Game renders every exact pick the picks route returns, and shows the Stayblz crest while loading.
 * Fixture horses only — not production data.
 */
import { expect, test, type Page, type Route } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

function horse(partial: Record<string, unknown>) {
  return {
    claimingPrice: 10000,
    claimingLabel: "CLAIM FOR $10,000",
    sire: "Sample Sire",
    dam: "Sample Dam",
    damSire: "Sample Damsire",
    whySummary: "the dam has a black-type record.",
    postTimeLocal: "1:40 PM",
    postTimeZone: "MT",
    salesChecked: true,
    vetChecked: true,
    valueScore: 80,
    ...partial,
  };
}

const exact = [
  horse({
    id: "chiringo",
    horseName: "Chiringo",
    sex: "C",
    age: 4,
    trackName: "Oaklawn Park",
    raceNumber: 5,
    raceDate: "2026-12-27",
    claimingPrice: 10000,
    claimingLabel: "CLAIM FOR $10,000",
    ownBlackTypeText: "At 3: 3rd a stakes",
    matchType: "exact",
    missedRules: [],
    valueScore: 120,
  }),
  horse({
    id: "ashaab",
    horseName: "Ashaab",
    sex: "F",
    age: 3,
    trackName: "Tampa Bay Downs",
    raceNumber: 2,
    raceDate: "2026-12-23",
    claimingPrice: 8000,
    claimingLabel: "CLAIM FOR $8,000",
    firstDamText: "Dam's record: stakes placed",
    matchType: "exact",
    missedRules: [],
    valueScore: 110,
  }),
  horse({
    id: "third",
    horseName: "Third Match",
    sex: "horse",
    age: 4,
    trackName: "Churchill Downs",
    raceNumber: 4,
    date: "2026-12-26",
    claimingPrice: 12500,
    claimingLabel: "CLAIM FOR $12,500",
    matchesRules: true,
    ownBlackTypeText: "Stakes placed",
    valueScore: 100,
  }),
];

const near = Array.from({ length: 20 }, (_, index) =>
  horse({
    id: `near-${index}`,
    horseName: `Near Miss ${index + 1}`,
    sex: "G",
    age: 5,
    trackName: "Belmont Park",
    raceNumber: 1,
    raceDate: "2026-12-22",
    matchType: "closest",
    missedRules: ["Gelding"],
    valueScore: 40 - index,
  }),
);

const picksBody = {
  count: 3,
  exactMatchCount: 3,
  totalEvaluated: 1917,
  emptyReason: null,
  updatedAt: "2026-12-21T15:04:00.000Z",
  picks: exact,
  nearMisses: near,
};

async function install(page: Page, hold: { picks: number; status: boolean }) {
  let releasePicks: (() => void) | null = null;
  let releaseStatus: (() => void) | null = null;
  let statusHold: Promise<void> | null = null;
  let picksHeld = 0;
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(
      "stayblz.claimGame.scoutRules",
      JSON.stringify({ sexes: ["horse_colt", "mare_filly"], blackType: "own_or_dam", maxStarts: null, maxClaimTag: null, maxAge: null }),
    );
  });
  let savedRules = {
    allowedSexes: ["colt_horse", "filly_mare"],
    blackType: "own_or_dam",
    maxStarts: null as number | null,
    maxClaimPrice: null as number | null,
    maxAge: null as number | null,
  };
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true } });
    }
    if (path === "/api/claim-game/status") {
      if (hold.status) {
        statusHold ??= new Promise<void>((resolve) => {
          releaseStatus = resolve;
        });
        await statusHold;
      }
      return route.fulfill({
        json: { available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false },
      });
    }
    if (path === "/api/claim-game/preferences") {
      if (method === "PUT") {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        savedRules = {
          allowedSexes: Array.isArray(body.allowedSexes) ? (body.allowedSexes as string[]) : savedRules.allowedSexes,
          blackType: typeof body.blackType === "string" ? body.blackType : savedRules.blackType,
          maxStarts: typeof body.maxStarts === "number" ? body.maxStarts : body.maxStarts === null ? null : savedRules.maxStarts,
          maxClaimPrice: typeof body.maxClaimPrice === "number" ? body.maxClaimPrice : body.maxClaimPrice === null ? null : savedRules.maxClaimPrice,
          maxAge: typeof body.maxAge === "number" ? body.maxAge : body.maxAge === null ? null : savedRules.maxAge,
        };
      }
      return route.fulfill({ json: { rules: savedRules } });
    }
    if (path === "/api/claim-game/picks") {
      if (picksHeld < hold.picks) {
        picksHeld += 1;
        await new Promise<void>((resolve) => {
          releasePicks = resolve;
        });
      }
      return route.fulfill({ json: picksBody });
    }
    if (path === "/api/claim-game/board") return route.fulfill({ json: { tiers: [], totalEntries: 0 } });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { watchlist: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
  return {
    releasePicks: () => releasePicks?.(),
    releaseStatus: () => releaseStatus?.(),
    holdPicks: () => {
      hold.picks += 1;
    },
  };
}

async function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test("exact picks render with the Stayblz loader and stay consistent with the count", async ({ page }) => {
  const gates = await install(page, { picks: 1, status: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  const loader = page.locator(".ai-brief-wait");
  await expect(loader).toBeVisible();
  await expect(loader.locator(".ai-brief-crest")).toBeVisible();
  await expect(loader).toContainText("Loading this week's picks…");
  await expect(page.getByRole("heading", { name: "0 match your rules" })).toHaveCount(0);
  gates.releasePicks();

  await expect(page.locator(".cg-match-count")).toHaveText("3 match your rules");
  await expect(page.locator(".cg-pick-list:not(.cg-near-list) .cg-pick")).toHaveCount(3);
  await expect(page.getByText("Chiringo")).toBeVisible();
  await expect(page.getByText("Ashaab")).toBeVisible();
  await expect(page.getByText("Third Match")).toBeVisible();
  await expect(page.getByRole("heading", { name: "0 match your rules" })).toHaveCount(0);
  await expect(page.getByText("Near Miss 1", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show 20 near misses" })).toBeVisible();

  await page.getByRole("button", { name: "Show 20 near misses" }).click();
  await expect(page.getByText("Near Miss 1", { exact: true })).toBeVisible();
  await expect(page.locator(".cg-pick-list:not(.cg-near-list) .cg-pick")).toHaveCount(3);
  await page.getByRole("button", { name: "Hide 20 near misses" }).click();
  await expect(page.getByText("Near Miss 1", { exact: true })).toHaveCount(0);

  await page.getByRole("tab", { name: /My Targets/ }).click();
  await expect(page.getByText("No targets yet. Watch & Alert on a pick saves that horse here.")).toBeVisible();
  await page.getByRole("tab", { name: "Top 20 Picks" }).click();
  await expect(page.getByText("Chiringo")).toBeVisible();
  await expect(page.locator(".cg-match-count")).toHaveText("3 match your rules");

  gates.holdPicks();
  await page.getByRole("button", { name: "Remove Black-type" }).click();
  await expect(loader).toBeVisible();
  await expect(loader.locator(".ai-brief-crest")).toBeVisible();
  await expect(loader).toContainText("Loading this week's picks…");
  gates.releasePicks();
  await expect(page.getByRole("button", { name: "Remove Black-type" })).toHaveCount(0);
  await expect(page.locator(".cg-match-count")).toHaveText("3 match your rules");
  await expect(page.locator(".cg-pick-list:not(.cg-near-list) .cg-pick")).toHaveCount(3);

  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.locator(".cg-match-count")).toHaveCount(0);
  await expect(page.getByText("Chiringo")).toBeVisible();
  await expect(page.getByRole("heading", { name: "0 match your rules" })).toHaveCount(0);

  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 768 ? 1024 : 900 });
    await expect(page.getByText("Chiringo")).toBeVisible();
    expect(await overflow(page), `no horizontal overflow at ${width}`).toBeLessThanOrEqual(1);
  }

  await page.evaluate(() => {
    document.documentElement.setAttribute("data-theme", "dark");
    document.querySelector(".gx-shell")?.setAttribute("data-theme", "dark");
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".ai-brief-crest")).toHaveCount(0);
  await expect(page.getByText("Ashaab")).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(1);
});

test("opening Claim Game uses the Stayblz crest loader", async ({ page }) => {
  const gates = await install(page, { picks: 0, status: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  const loader = page.locator(".ai-brief-wait");
  await expect(loader).toBeVisible();
  await expect(loader.locator(".ai-brief-crest")).toBeVisible();
  await expect(loader).toContainText("Opening Claim Game…");
  gates.releaseStatus();
  await expect(page.getByText("Chiringo")).toBeVisible();
  await expect(page.locator(".cg-match-count")).toHaveText("3 match your rules");
  await expect(page.locator(".cg-pick")).toHaveCount(3);
});
