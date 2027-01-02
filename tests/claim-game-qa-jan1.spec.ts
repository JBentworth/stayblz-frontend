import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

const CATALOG_LEAK =
  "SARAUG'24 $230K · {'sale': 'New York Bred Yearlings', 'hip': '373', 'date': '2024-08-11', 'price': 'not shown', 'source': 'https://www.fasigtipton.com/catalogs/2024/0811/373.pdf'}";

function horse(partial: Record<string, unknown>) {
  return {
    track: "Oaklawn Park",
    raceNumber: 5,
    raceDate: "2027-01-03",
    claimingPrice: 16000,
    claimingLabel: "CLAIM FOR $16,000",
    sex: "F",
    age: 4,
    stayblzScore: 70,
    ...partial,
  };
}

async function seed(page: Page) {
  await page.clock.setFixedTime(new Date("2027-01-02T18:00:00Z"));
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.account-owner", user.id);
    localStorage.setItem("stayblz.alerts.firstSeenAt", String(Date.now() - 3 * 24 * 60 * 60 * 1000));
  }, member);
}

async function install(page: Page, options: { watchDelayMs?: number } = {}) {
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ alertSettings: true });
    if (path === "/api/claim-game/status") {
      return json({ available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false });
    }
    if (path === "/api/claim-game/preferences") return json({ rules: {} });
    if (path === "/api/claim-game/picks") {
      return json({
        window: url.searchParams.get("window") || "week",
        weekStart: "2027-01-01",
        weekEnd: "2027-01-07",
        weekPickCount: 2,
        picks: [
          horse({
            id: "straight-1",
            horseName: "Straight Horse",
            isOptionalClaiming: false,
            commercialValueEstimate: { lowUsd: 18000, highUsd: 24000 },
            salesHistoryText: CATALOG_LEAK,
            salesHistory: { catalogSales: CATALOG_LEAK, maxSalePriceUsd: 230000 },
            salePriceUsd: 230000,
          }),
          horse({
            id: "optional-1",
            horseName: "Optional Horse",
            isOptionalClaiming: true,
            claimingPrice: 20000,
            commercialValueEstimate: null,
            compCount: 0,
          }),
        ],
      });
    }
    if (path === "/api/claim-game/board") {
      return json({
        entries: [
          horse({
            id: "entry-1",
            horseName: "Promise Me Amelody",
            salesHistoryText: CATALOG_LEAK,
            salesHistory: { catalogSales: CATALOG_LEAK, maxSalePriceUsd: 230000 },
            salePriceUsd: 230000,
            commercialValueEstimate: { lowUsd: 18000, highUsd: 24000 },
            ownBlackTypeText: "First dam (Warrior'S Promise): At 3: 2nd Ross McLeod S.",
            damBlackTypeText: "At 3: 2nd Ross McLeod S.",
            damBlackType: true,
            whatsNotGood: ["Vet's list not checked", "Mcl"],
          }),
        ],
        totalEntries: 1,
      });
    }
    if (path === "/api/claim-game/watchlist") {
      if (options.watchDelayMs) await new Promise((resolve) => setTimeout(resolve, options.watchDelayMs));
      return json({
        watchlist: [
          horse({
            id: "watch-1",
            horseName: "Laughing Boy",
            raceDate: "2027-01-03",
            commercialValueEstimate: { lowUsd: 8000, highUsd: 12000 },
          }),
        ],
      });
    }
    if (path === "/api/my-racing/virtual") return json({ horses: [] });
    return json({});
  });
}

test("Claim Game first load renders without React error #310", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await seed(page);
  await install(page);
  await page.goto("/claim-game?window=week");
  await expect(page.getByRole("heading", { name: "Claim Game" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Straight Horse")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1200);
  expect(errors.filter((line) => /#310|Rendered more hooks/i.test(line)), errors.join("\n")).toEqual([]);
  await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
});

test("catalog sale dicts render as readable wrapping text", async ({ page }) => {
  await seed(page);
  await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/claim-game?tab=entries");
  const card = page.locator(".cg-pick").filter({ hasText: "Promise Me Amelody" });
  await expect(card).toBeVisible({ timeout: 20_000 });
  await expect(card.getByLabel("Auction sales for Promise Me Amelody").getByText(/New York Bred Yearlings/)).toBeVisible();
  await expect(card.getByText(/\{'sale'/)).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("Top Picks optionalClaim syncs to the URL and survives reload", async ({ page }) => {
  await seed(page);
  await install(page);
  await page.goto("/claim-game?window=week");
  await expect(page.getByText("Straight Horse")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("radio", { name: "Optional only" }).click();
  await expect(page).toHaveURL(/optionalClaim=optional/);
  await expect(page.getByText("Optional Horse")).toBeVisible();
  await expect(page.getByText("Straight Horse")).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL(/optionalClaim=optional/);
  await expect(page.getByRole("radio", { name: "Optional only" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Optional Horse")).toBeVisible({ timeout: 20_000 });
});

test("finished no-comps cards say No sale comps on file", async ({ page }) => {
  await seed(page);
  await install(page);
  await page.goto("/claim-game?window=week");
  const card = page.locator(".cg-pick").filter({ hasText: "Optional Horse" });
  await expect(card).toBeVisible({ timeout: 20_000 });
  await expect(card.getByText("No sale comps on file")).toBeVisible();
  await expect(card.getByText("Comps pending")).toHaveCount(0);
});

test("My Targets shows a loading state while the watchlist is in flight", async ({ page }) => {
  await seed(page);
  await install(page, { watchDelayMs: 2500 });
  await page.goto("/claim-game?tab=targets");
  await expect(page.getByRole("heading", { name: "My Targets" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Loading your targets…")).toBeVisible();
  await expect(page.getByText("Laughing Boy")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Loading your targets…")).toHaveCount(0);
});
