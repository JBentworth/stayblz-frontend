import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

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

type Mode = {
  picks?: "ok" | "503" | "stale";
  holdFilteredBoard?: boolean;
};

async function install(page: Page, mode: Mode = {}) {
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ alertSettings: true });
    if (path === "/api/claim-game/status") {
      return json({ available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: true });
    }
    if (path === "/api/claim-game/preferences") return json({ rules: {} });
    if (path === "/api/claim-game/picks") {
      if (mode.picks === "503") return json({ error: "unavailable" }, 503);
      return json({
        stale: mode.picks === "stale",
        window: url.searchParams.get("window") || "week",
        weekStart: "2027-01-01",
        weekEnd: "2027-01-07",
        weekPickCount: 1,
        picks: [
          horse({
            id: "saved-1",
            horseName: "Saved Pick",
            firstDamText: "Won the Test Stakes",
            damBlackTypeText: "Won the Test Stakes",
            ownBlackTypeText: "Stakes placed",
            saleComps: [
              { priceUsd: 230000, text: "New York Bred Yearlings · Hip 373 · $230,000" },
              { priceUsd: 230000, text: "New York Bred Yearlings · Hip 373 · $230,000" },
            ],
            salesHistoryText: "New York Bred Yearlings · Hip 373 · $230,000",
            salePriceUsd: 230000,
          }),
        ],
      });
    }
    if (path === "/api/claim-game/board") {
      const optional = url.searchParams.get("optionalOnly") === "1" || url.searchParams.get("optionalClaiming") === "optional";
      if (optional && mode.holdFilteredBoard) await new Promise((resolve) => setTimeout(resolve, 8_000));
      const entries = [
        horse({ id: "straight-entry", horseName: "Straight Entry", isOptionalClaiming: false }),
        horse({ id: "optional-entry", horseName: "Optional Entry", isOptionalClaiming: true, claimingPrice: 20000 }),
      ].filter((entry) => !optional || entry.isOptionalClaiming);
      return json({ entries, totalEntries: entries.length, hasMore: false });
    }
    if (path === "/api/claim-game/watchlist") return json({ items: [] });
    if (path === "/api/my-racing/virtual") return json({ horses: [] });
    return json({});
  });
}

for (const width of [1280, 390]) {
  test(`filtered Entries reload paints cached cards at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await seed(page);
    await install(page);
    await page.goto("/claim-game?tab=entries");
    await expect(page.getByText("Straight Entry")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Optional Entry")).toBeVisible();

    await install(page, { holdFilteredBoard: true });
    await page.goto("/claim-game?tab=entries&optionalClaim=optional");
    await expect(page.getByText("Optional Entry")).toBeVisible({ timeout: 2_000 });
    await expect(page.getByText("Straight Entry")).toHaveCount(0);
    await expect(page.getByText(/could not be loaded/i)).toHaveCount(0);
  });

  test(`cold picks 503 keeps saved picks and retries at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await seed(page);
    await install(page);
    await page.goto("/claim-game?window=week");
    await expect(page.getByText("Saved Pick")).toBeVisible({ timeout: 20_000 });

    await install(page, { picks: "503" });
    await page.reload();
    await expect(page.getByText("Saved Pick")).toBeVisible({ timeout: 5_000 });
    await expect(page.getByRole("status").filter({ hasText: "Showing saved picks — refreshing" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);

    await install(page, { picks: "ok" });
    await expect(page.getByText("Showing saved picks — refreshing")).toHaveCount(0, { timeout: 8_000 });
    await expect(page.getByText("Saved Pick")).toBeVisible();
  });

  test(`stale picks show Updating and dam plus sale copy is not repeated at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await seed(page);
    await install(page, { picks: "stale" });
    await page.goto("/claim-game?window=week");
    const card = page.locator(".cg-pick").filter({ hasText: "Saved Pick" });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("status").filter({ hasText: "Updating…" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
    await expect(card.getByText(/Won the Test Stakes/)).toHaveCount(1);
    await expect(card.getByLabel("Auction sales for Saved Pick").getByText(/Hip 373/)).toHaveCount(1);
  });
}
