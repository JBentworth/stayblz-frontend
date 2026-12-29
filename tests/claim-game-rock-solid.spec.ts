import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "member",
  username: "member",
  displayName: "Racing Member",
  role: "member",
};

const fixtureNow = new Date("2026-12-27T18:00:00Z");
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(fixtureNow);

const snapshot = {
  id: member.id,
  username: member.username,
  displayName: member.displayName,
  role: member.role,
};

function horse(partial: Record<string, unknown>) {
  return {
    track: "Oaklawn Park",
    raceNumber: 5,
    raceDate: today,
    claimingPrice: 10000,
    claimingLabel: "CLAIM FOR $10,000",
    sex: "F",
    age: 4,
    ...partial,
  };
}

async function seed(page: Page) {
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.account-owner", user.id);
  }, snapshot);
}

async function install(
  page: Page,
  options: {
    sessionDelayMs?: number;
    picksDelayMs?: number;
    consent402?: boolean;
    todayEmpty?: boolean;
    watchlist?: Record<string, unknown>[];
    entries?: Record<string, unknown>[];
  } = {},
) {
  await seed(page);
  // The fixtures use Dec 27, 2026 race dates. Pin the page clock to that day so targets dated Dec 27
  // stay current instead of moving to Past races once the real date rolls past Dec 27.
  await page.clock.setFixedTime(fixtureNow);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") {
      if (options.sessionDelayMs) await new Promise((resolve) => setTimeout(resolve, options.sessionDelayMs));
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/claim-game/status") {
      if (options.consent402) return json({ code: "CONSENT_REQUIRED", error: "Consent required" }, 402);
      return json({
        available: true,
        hasAccess: true,
        hasConsent: true,
        hasPaymentMethod: false,
        complimentary: false,
        priceFormatted: "$99/month",
        consentText: "I agree Stayblz bills Claim Game at $99/month, billed monthly.",
      });
    }
    if (path === "/api/claim-game/preferences") return json({ rules: {} });
    if (path === "/api/claim-game/picks") {
      if (options.picksDelayMs) await new Promise((resolve) => setTimeout(resolve, options.picksDelayMs));
      const window = url.searchParams.get("window") || "today";
      if (options.todayEmpty && window === "today") {
        return json({
          window: "today",
          windowStart: "2026-12-26",
          windowEnd: "2026-12-26",
          weekStart: "2026-12-25",
          weekEnd: "2026-12-31",
          todayPickCount: 0,
          tomorrowPickCount: 1,
          weekPickCount: 2,
          picks: [],
        });
      }
      const picks = window === "week" || options.todayEmpty
        ? [
            horse({ id: "week-1", horseName: "Solid Week Horse", raceDate: "2026-12-28" }),
            horse({
              id: "live-1",
              horseName: "She's Lookin Lucky",
              overallScore: 49,
              valueTier: 2,
              valueTierLabel: "Playable",
              valueTierPhrase: "Overall 49 · Playable",
              stakesWins: { total: 0 },
              stakesPlaced: { total: 1 },
              commercialValueEstimate: { lowUsd: 85000, highUsd: 125000, vsClaimPct: 425, basis: ["Racing residual"] },
              photo: { url: "https://static.americasbestracing.net/horse.jpg", verifiedMatch: true, credit: "ABR" },
            }),
          ]
        : [horse({ id: "today-1", horseName: "Today Standout" })];
      return json({
        window,
        windowStart: window === "week" ? "2026-12-25" : "2026-12-26",
        windowEnd: window === "week" ? "2026-12-31" : "2026-12-26",
        weekStart: "2026-12-25",
        weekEnd: "2026-12-31",
        todayPickCount: options.todayEmpty ? 0 : 1,
        weekPickCount: 2,
        picks,
      });
    }
    if (path === "/api/claim-game/watchlist") {
      return json({ watchlist: options.watchlist ?? [] });
    }
    if (path === "/api/claim-game/board") {
      const sex = url.searchParams.get("sex");
      const signal = url.searchParams.get("signal");
      const rows = options.entries ?? [
        horse({
          id: "cats-meow",
          horseName: "Cat's Meow",
          claimingPrice: null,
          claimingLabel: "Not a claiming race",
          isClaiming: false,
          raceType: "Maiden Special Weight",
          sex: "F",
          damBlackType: true,
        }),
        horse({ id: "hot-filly", horseName: "Hot Filly", sex: "filly", ownBlackType: true }),
      ];
      const filtered = rows.filter((row) => {
        if (sex === "fm" && !/f|m|filly|mare/i.test(String(row.sex ?? ""))) return false;
        if (signal === "dam" && row.damBlackType !== true) return false;
        return true;
      });
      return json({ entries: filtered, totalEntries: filtered.length, tracks: ["Oaklawn Park"], dates: [today] });
    }
    if (path === "/api/my-racing/virtual") return json({ horses: [] });
    return json({});
  });
}

test("free Claim Game copy never shows $99/month and 402 consent does not dead-end", async ({ page }) => {
  await install(page, { consent402: true });
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Claim Game", level: 1 })).toBeVisible();
  await expect(page.getByText("$99/month")).toHaveCount(0);
  await expect(page.getByText("billed monthly")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
  await expect(page.getByText("Claim Game didn't open")).toHaveCount(0);
});

test("direct Claim Game loads paint without a long session hang", async ({ page }) => {
  await install(page, { sessionDelayMs: 1800 });
  for (const path of ["/claim-game", "/claim-game?window=week", "/claim-game?tab=entries"]) {
    const opened = Date.now();
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Claim Game", level: 1 })).toBeVisible({ timeout: 2500 });
    expect(Date.now() - opened).toBeLessThan(2500);
  }
});

test("live pick cards show commercial value and skip duplicate overall text", async ({ page }) => {
  await install(page);
  await page.goto("/claim-game?window=week");
  const card = page.locator(".cg-pick").filter({ hasText: "She's Lookin Lucky" });
  await expect(card).toBeVisible();
  await expect(card.getByText("$85K – $125K")).toBeVisible();
  await expect(card.getByText("Comps pending")).toHaveCount(0);
  await expect(card.getByText("Overall 49 · Playable")).toHaveCount(0);
  await expect(page.getByLabel("Sort")).toBeVisible();
  await expect(card.getByRole("link", { name: "Oaklawn Park · Race 5" })).toHaveAttribute("href", "/stayblz-data?track=oaklawn&race=5&date=2026-12-27");
});

test("My Targets match Top 20 black type and hide past races", async ({ page }) => {
  await install(page, {
    watchlist: [
      {
        id: "watch-skull",
        horseName: "Skull My Love",
        raceDate: today,
        ownBlackType: false,
        entry: { id: "skull", horseName: "Skull My Love", raceDate: today, ownBlackType: false },
      },
      {
        id: "watch-otago",
        horseName: "Otago",
        raceDate: "2026-12-19",
        entry: { id: "otago", horseName: "Otago", raceDate: "2026-12-19" },
      },
    ],
  });
  await page.route("**/api/claim-game/picks**", (route) =>
    route.fulfill({
      json: {
        window: "week",
        weekStart: "2026-12-25",
        weekEnd: "2026-12-31",
        picks: [
          horse({
            id: "skull",
            horseName: "Skull My Love",
            ownBlackType: true,
            ownBlackTypeText: "At 3: 1st Honeybee S.",
            damBlackType: true,
            stakesWins: { total: 1 },
            stakesPlaced: { total: 2 },
            commercialValueEstimate: { lowUsd: 40000, highUsd: 60000 },
          }),
        ],
      },
    }),
  );
  await page.goto("/claim-game?tab=targets");
  await expect(page.getByRole("heading", { name: "My Targets" })).toBeVisible();
  await expect(page.getByText("Skull My Love")).toBeVisible();
  await expect(page.locator(".cg-target").filter({ hasText: "Skull My Love" }).locator(".cg-bt-summary")).toContainText("At 3: 1st Honeybee S.");
  await expect(page.locator(".cg-targets > .cg-target-list").getByText("Otago")).toHaveCount(0);
  await expect(page.getByText("Past races")).toBeVisible();
  await page.getByText("Past races").click();
  await expect(page.locator(".cg-past-targets").getByText("Otago")).toBeVisible();
});

test("non-claiming race cards say why watch this horse", async ({ page }) => {
  await install(page);
  await page.goto("/claim-game?tab=entries");
  const card = page.locator(".cg-pick").filter({ hasText: "Cat's Meow" });
  await expect(card.getByText("Not a claiming race")).toBeVisible();
  await expect(card.getByText("Why watch this horse")).toBeVisible();
  await expect(card.getByText("Why claim this horse")).toHaveCount(0);
});

test("applying a Race Entries filter does not flash No horses match while loading", async ({ page }) => {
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
      return json({ picks: [horse({ id: "today-1", horseName: "Today Standout" })], nearMisses: [] });
    }
    if (path === "/api/claim-game/watchlist") return json({ watchlist: [] });
    if (path === "/api/claim-game/board") {
      const filtered = Boolean(url.searchParams.get("sire") || url.searchParams.get("sex"));
      if (filtered) await new Promise((resolve) => setTimeout(resolve, 700));
      const rows = filtered
        ? [horse({ id: "hot-filly", horseName: "Hot Filly", sex: "filly", sire: "Into Mischief" })]
        : [
            horse({ id: "runner-1", horseName: "Runner 1", sex: "colt", sire: "Curlin" }),
            horse({ id: "hot-filly", horseName: "Hot Filly", sex: "filly", sire: "Into Mischief" }),
          ];
      return json({
        entries: rows,
        totalEntries: filtered ? 1 : 22,
        hasMore: !filtered,
        tracks: ["Oaklawn Park"],
        dates: [today],
        availableSires: ["Curlin", "Into Mischief"],
      });
    }
    if (path === "/api/my-racing/virtual") return json({ horses: [] });
    return json({});
  });
  await page.goto("/claim-game?tab=entries");
  await expect(page.getByText("Runner 1")).toBeVisible();
  await page.getByRole("button", { name: "Filters" }).click();
  const filters = page.getByRole("dialog", { name: "Filters" });
  await filters.getByRole("button", { name: /Sire/ }).click();
  await filters.getByRole("option", { name: "Into Mischief" }).click();
  await filters.getByRole("button", { name: /Show/ }).click();
  await expect(page.getByText("No horses match")).toHaveCount(0);
  await expect(page.getByText("0 horses")).toHaveCount(0);
  await expect(page.getByText("Hot Filly")).toBeVisible();
  await expect(page.getByText("No horses match")).toHaveCount(0);
});

test("empty today fallback header, no stale flash, and Race Entries filters survive reload", async ({ page }) => {
  await install(page, { todayEmpty: true, picksDelayMs: 400 });
  await page.goto("/claim-game");
  await expect(page.getByText("Today Standout")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: /This Week/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Solid Week Horse")).toBeVisible();
  await expect(page.locator(".cg-picks-week")).not.toHaveText(/^Dec 26$/);

  await page.goto("/claim-game?tab=entries&sex=fm&signal=dam");
  await expect(page.getByText("Cat's Meow")).toBeVisible();
  await expect(page).toHaveURL(/sex=fm/);
  await expect(page).toHaveURL(/signal=dam/);
  await page.reload();
  await expect(page.getByText("Cat's Meow")).toBeVisible();
  await expect(page).toHaveURL(/sex=fm/);
  await expect(page).toHaveURL(/signal=dam/);
});
