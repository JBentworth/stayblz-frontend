/**
 * Claim Game renders every exact pick the picks API returns, and Race Entries
 * lists claiming and non-claiming horses from the board. Fixture horses only.
 */
import { expect, test, type Page, type Route } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

function pick(partial: Record<string, unknown>) {
  return {
    sex: "F",
    age: 4,
    ownBlackTypeText: "At 3: stakes-placed",
    firstDamText: "Dam's record: stakes winner",
    record: "8 sts: 2-1-1",
    matchType: "exact",
    missedRules: [],
    whySummary: "Entered for a claiming tag.",
    pedigree: "Sire × Dam, by Damsire",
    ...partial,
  };
}

const exact = [
  pick({ id: "chiringo", horseName: "Chiringo", sex: "F", trackName: "Oaklawn Park", raceNumber: 5, raceDate: "2026-12-27", claimingPrice: 10000, claimingLabel: "CLAIM FOR $10,000" }),
  pick({ id: "ashaab", horseName: "Ashaab", sex: "C", trackName: "Tampa Bay Downs", raceNumber: 2, raceDate: "2026-12-23", claimingPrice: 8000, claimingLabel: "CLAIM FOR $8,000" }),
  pick({ id: "third", horseName: "Third Horse", sex: "M", trackName: "Gulfstream Park", raceNumber: 4, raceDate: "2026-12-26", claimingPrice: 12000, claimingLabel: "CLAIM FOR $12,000" }),
];

const near = Array.from({ length: 20 }, (_, index) =>
  pick({
    id: `near-${index}`,
    horseName: `Near ${index}`,
    sex: "G",
    trackName: "Oaklawn Park",
    raceNumber: 8,
    raceDate: "2026-12-27",
    claimingPrice: 10000,
    ownBlackTypeText: "",
    firstDamText: "",
    matchType: "closest",
    missedRules: ["Gelding"],
  }),
);

const board = {
  totalEntries: 3,
  hasMore: false,
  tracks: ["Oaklawn Park", "Tampa Bay Downs"],
  tiers: [
    {
      label: "$10k–$24k",
      entries: [
        {
          id: "chiringo",
          horseName: "Chiringo",
          sex: "F",
          trackName: "Oaklawn Park",
          raceNumber: 5,
          raceDate: "2026-12-27",
          claimingPrice: 10000,
          claimingLabel: "CLAIM FOR $10,000",
          isClaiming: true,
          programNumber: "4",
          postPosition: 6,
          jockey: "R. Bejarano",
          trainer: "S. Asmussen",
          owner: "Oaklawn Stable",
          morningLine: "5-2",
          distance: "6f",
          surface: "Dirt",
          purse: 28000,
          raceConditions: "Claiming",
          raceType: "CLM",
        },
        {
          id: "ashaab",
          horseName: "Ashaab",
          sex: "C",
          trackName: "Tampa Bay Downs",
          raceNumber: 2,
          raceDate: "2026-12-23",
          claimingPrice: 8000,
          claimingLabel: "CLAIM FOR $8,000",
          isClaiming: true,
          jockey: "S. Camacho",
          trainer: "K. Smith",
        },
      ],
    },
    {
      label: "Not a claiming race",
      entries: [
        {
          id: "open-runner",
          horseName: "Open Runner",
          trackName: "Oaklawn Park",
          raceNumber: 6,
          raceDate: "2026-12-27",
          isClaiming: false,
          claimingLabel: "Not a claiming race",
          raceType: "ALW",
          jockey: "F. Prat",
          distance: "1 1/16m",
          surface: "Dirt",
        },
      ],
    },
  ],
};

async function install(page: Page, hold: "picks" | "board" | "none" = "none") {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem(
      "stayblz.claimGame.scoutRules",
      JSON.stringify({ sexes: ["horse_colt", "mare_filly"], blackType: "own_or_dam", maxStarts: null, maxClaimTag: null, maxAge: null }),
    );
  });
  await page.route("**/api/**", async (route: Route) => {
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
      return route.fulfill({ json: { rules: { allowedSexes: ["colt_horse", "filly_mare"], blackType: "own_or_dam", maxStarts: null, maxClaimPrice: null, maxAge: null } } });
    }
    if (path === "/api/claim-game/picks") {
      if (hold === "picks") await gate;
      return route.fulfill({
        json: {
          totalEvaluated: 1917,
          count: 3,
          exactMatchCount: 3,
          emptyReason: null,
          updatedAt: "2026-12-21T18:00:00.000Z",
          picks: exact,
          nearMisses: near,
        },
      });
    }
    if (path === "/api/claim-game/board") {
      if (hold === "board") await gate;
      return route.fulfill({ json: board });
    }
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: { watchlist: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
  return release;
}

test("exact picks render together with the Stayblz loader, not the empty state", async ({ page }) => {
  const release = await install(page, "picks");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  const loader = page.locator(".sb-startup.is-inline");
  await expect(loader).toBeVisible();
  await expect(loader.locator(".sb-startup-mark")).toBeVisible();
  await expect(loader).toContainText("Loading this week's picks…");
  release();
  await expect(page.locator(".cg-match-count")).toHaveText("3 match your rules");
  await expect(page.locator(".cg-pick-list:not(.cg-near-list) .cg-pick")).toHaveCount(3);
  await expect(page.getByText("Chiringo")).toBeVisible();
  await expect(page.getByText("Ashaab")).toBeVisible();
  await expect(page.getByText("Third Horse")).toBeVisible();
  await expect(page.getByRole("heading", { name: "0 match your rules" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show 20 near misses" })).toBeVisible();
  await expect(page.getByText("Near 0")).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("Race Entries lists every horse and filters without a native control", async ({ page }) => {
  const release = await install(page, "board");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game");
  await page.getByRole("tab", { name: "Race Entries" }).click();
  const loader = page.locator(".sb-startup.is-inline");
  await expect(loader).toBeVisible();
  await expect(loader).toContainText("Loading race entries…");
  release();
  await expect(page.getByRole("button", { name: /Sort/ })).toContainText("Hottest claims first");
  await expect(page.getByRole("button", { name: /Per page/ })).toContainText("15");
  await expect(page.getByText("Page 1 of 1")).toBeVisible();
  await expect(page.getByText("Chiringo")).toBeVisible();
  await expect(page.getByText("Ashaab")).toBeVisible();
  await expect(page.getByText("Open Runner")).toBeVisible();
  await expect(page.getByText("Not a claiming race").first()).toBeVisible();
  await expect(page.getByText("Jockey R. Bejarano")).toBeVisible();
  await expect(page.getByText("Owner Oaklawn Stable")).toBeVisible();
  await expect(page.getByText("ML 5-2")).toBeVisible();
  await expect(page.getByText("Program 4")).toBeVisible();
  await expect(page.getByText("Post 6")).toBeVisible();
  await expect(page.locator("select")).toHaveCount(0);
  await expect(page.locator('input[type="checkbox"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Filters" }).click();
  const filters = page.getByRole("dialog", { name: "Filters" });
  await expect(filters.getByText("Narrow the entries without leaving the list")).toBeVisible();
  await expect(filters.getByRole("button", { name: "Close" })).toBeVisible();
  await expect(filters.getByRole("radio", { name: "Claiming only" })).toContainText("2");
  await expect(filters.getByRole("radio", { name: "Non-claiming" })).toContainText("1");
  await expect(filters.getByLabel("Search race entries")).toHaveCount(0);
  await expect(filters.getByText("Search / Horse")).toHaveCount(0);
  await filters.getByRole("radio", { name: "Claiming only" }).click();
  await expect(filters.getByRole("button", { name: "Show 2 horses" })).toBeVisible();
  await filters.getByRole("button", { name: "Show 2 horses" }).click();
  await expect(page.getByText("Open Runner")).toHaveCount(0);
  await expect(page.getByText("Chiringo")).toBeVisible();
  await expect(page.getByText("Ashaab")).toBeVisible();

  await page.getByRole("button", { name: /^Filters/ }).click();
  await filters.getByRole("radio", { name: "Any race" }).click();
  await filters.getByRole("button", { name: /^Track,/ }).click();
  await filters.getByRole("option", { name: "Oaklawn Park" }).click();
  await expect(filters.getByRole("button", { name: "Show 2 horses" })).toBeVisible();
  await filters.getByRole("button", { name: /Race Date/ }).click();
  await filters.getByRole("option", { name: "Dec 23, 2026" }).click();
  await expect(filters.getByRole("button", { name: "Show 0 horses" })).toBeVisible();
  await filters.getByRole("button", { name: /Race Date/ }).click();
  await filters.getByRole("option", { name: "Any date" }).click();
  await filters.getByRole("button", { name: /^Track,/ }).click();
  await filters.getByRole("option", { name: "Tampa Bay Downs" }).click();
  await expect(filters.getByRole("button", { name: "Show 1 horse" })).toBeVisible();
  await filters.getByRole("button", { name: "Show 1 horse" }).click();
  await expect(filters).toBeHidden();
  await expect(page.getByText("Ashaab")).toBeVisible();
  await expect(page.getByText("Chiringo")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Clear all" })).toBeVisible();

  for (const width of [390, 400, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `no horizontal overflow at ${width}`).toBeLessThanOrEqual(1);
    const perPage = page.getByRole("button", { name: /Per page/ });
    const box = await perPage.boundingBox();
    expect(box, `per page is on screen at ${width}`).toBeTruthy();
    expect((box?.x ?? 0) + (box?.width ?? 0), `per page is not cut off at ${width}`).toBeLessThanOrEqual(width + 1);
  }
});
