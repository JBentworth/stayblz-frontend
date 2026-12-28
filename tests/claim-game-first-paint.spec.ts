import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

const SHELL_DELAY_MS = 12_000;

async function seed(page: Page) {
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.account-owner", user.id);
  }, member);
}

function horse(partial: Record<string, unknown>) {
  return {
    track: "Oaklawn Park",
    raceNumber: 5,
    raceDate: "2026-12-26",
    claimingPrice: 16000,
    claimingLabel: "CLAIM FOR $16,000",
    sex: "F",
    age: 4,
    ...partial,
  };
}

test("hard reload paints pick cards as soon as status and picks resolve", async ({ page }) => {
  await seed(page);
  const started = Date.now();
  let picksAt = 0;
  let statusAt = 0;
  const shellDone = new Set<string>();
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/claim-game/status") {
      await delay(200);
      statusAt = Date.now();
      return json({ available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false });
    }
    if (path === "/api/claim-game/picks") {
      await delay(400);
      picksAt = Date.now();
      return json({
        window: url.searchParams.get("window") || "today",
        windowStart: "2026-12-26",
        windowEnd: "2026-12-26",
        weekStart: "2026-12-25",
        weekEnd: "2026-12-31",
        todayPickCount: 1,
        weekPickCount: 1,
        picks: [horse({ id: "today-1", horseName: "Today Standout", commercialValueEstimate: { lowUsd: 40000, highUsd: 60000 } })],
      });
    }
    if (path === "/api/claim-game/preferences") return json({ rules: {} });
    if (
      path === "/api/workspaces" ||
      path === "/api/features" ||
      path === "/api/updates" ||
      path === "/api/notifications/settings" ||
      path === "/api/notifications/alerts" ||
      path === "/api/ai/status" ||
      path === "/api/tv/status" ||
      path === "/api/claim-game/watchlist" ||
      path === "/api/claim-game/board" ||
      path === "/api/nominations/races" ||
      path === "/api/paddock/alerts" ||
      path.startsWith("/api/messages/unread")
    ) {
      await delay(SHELL_DELAY_MS);
      shellDone.add(path);
      if (path === "/api/workspaces") return json({ stables: [] });
      if (path === "/api/claim-game/watchlist") return json({ watchlist: [] });
      if (path === "/api/claim-game/board") return json({ entries: [], totalEntries: 0 });
      if (path.startsWith("/api/updates")) return json({ updates: [] });
      if (path.startsWith("/api/messages/unread")) return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
      return json({});
    }
    return json({});
  });

  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Claim Game", level: 1 })).toBeVisible({ timeout: 15_000 });
  const headingAt = Date.now();
  const card = page.locator(".cg-pick").filter({ hasText: "Today Standout" });
  await expect(card).toBeVisible({ timeout: 8_000 });
  const cardsAt = Date.now();
  await expect(card.getByRole("button", { name: /Watch/ })).toBeEnabled();
  expect(statusAt).toBeGreaterThan(0);
  expect(picksAt).toBeGreaterThan(0);
  expect(cardsAt - Math.max(statusAt, picksAt, headingAt)).toBeLessThan(3_000);
  expect(shellDone.size).toBe(0);
  expect(started).toBeGreaterThan(0);
});

test("cards show sale comps instead of Comps pending", async ({ page }) => {
  // Pin the clock to the fixture race day (2026-12-26) so the My Targets card stays in the
  // current list instead of moving under the collapsed "Past races" group after that date.
  await page.clock.setFixedTime(new Date("2026-12-26T19:00:00Z"));
  await seed(page);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/claim-game/status") {
      return json({ available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false });
    }
    if (path === "/api/claim-game/preferences") return json({ rules: {} });
    if (path === "/api/claim-game/picks") {
      return json({
        window: "week",
        weekStart: "2026-12-25",
        weekEnd: "2026-12-31",
        picks: [
          horse({
            id: "comps-1",
            horseName: "Sale Comp Horse",
            commercialValueEstimate: null,
            saleComps: [{ priceUsd: 42000 }, { salePriceUsd: 58000 }],
          }),
        ],
      });
    }
    if (path === "/api/claim-game/watchlist") {
      return json({
        watchlist: [
          {
            id: "watch-comps",
            horseName: "Sale Comp Horse",
            raceDate: "2026-12-26",
            commercialValueEstimate: null,
            saleComps: [{ priceUsd: 42000 }, { salePriceUsd: 58000 }],
          },
        ],
      });
    }
    if (path === "/api/claim-game/board") return json({ entries: [], totalEntries: 0 });
    if (path === "/api/my-racing/virtual") return json({ horses: [] });
    return json({});
  });

  await page.goto("/claim-game?window=week");
  const card = page.locator(".cg-pick").filter({ hasText: "Sale Comp Horse" });
  await expect(card.getByText("$42K – $58K")).toBeVisible({ timeout: 15_000 });
  await expect(card.getByText("Comps pending")).toHaveCount(0);

  await page.goto("/claim-game?tab=targets");
  await expect(page.getByText("Sale Comp Horse")).toBeVisible({ timeout: 10_000 });
  const target = page.locator(".cg-target").filter({ hasText: "Sale Comp Horse" });
  await expect(target.getByText("$42K – $58K")).toBeVisible();
  await expect(target.getByText("Comps pending")).toHaveCount(0);
});
