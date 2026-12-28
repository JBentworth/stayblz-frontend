/**
 * Claim Game should open when status or picks are slow but successful.
 * Retry appears only after the server actually fails. Fixture horses only.
 */
import { expect, test, type Page, type Route } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

const pick = {
  id: "timeout-1",
  horseName: "Timeout Standout",
  track: "Oaklawn Park",
  raceNumber: 5,
  raceDate: "2026-12-25",
  claimingPrice: 10000,
  claimingLabel: "CLAIM FOR $10,000",
  sex: "F",
};

type Hold = "status" | "picks" | "preferences" | "none";
type Fail = "status" | "none";

async function install(page: Page, hold: Hold = "none", fail: Fail = "none") {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let hang = hold;
  let failing = fail;
  const picksStarted: string[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/ai/status") return json({ available: false });
    if (path === "/api/health") return json({ ok: true });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/overview") {
      return json({
        today: "2026-12-25",
        building: false,
        updatedAt: null,
        coverage: { from: "2026-11-25", to: "2026-12-27" },
        tracks: [],
        counts: { meetingsToday: 0, racesToday: 0, resultsToday: 0, stakesAhead: 0 },
        upcoming: [],
        results: [],
        stakes: { upcoming: [], results: [] },
        leaders: { horses: [], jockeys: [], trainers: [] },
        inForm: [],
      });
    }
    if (path === "/api/my-racing/race-watch") return json({ horses: [], building: false, updatedAt: null });
    if (path === "/api/public/racing-overview") return json({ sections: { notes: [] }, fetchedAt: "2026-12-25T06:00:00Z" });
    if (path === "/api/claim-game/status") {
      if (failing === "status") {
        return route.fulfill({ status: 503, json: { error: "Stayblz is busy right now." } });
      }
      if (hang === "status") await held;
      return json({ available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false });
    }
    if (path === "/api/claim-game/preferences") {
      if (hang === "preferences") await held;
      return json({ rules: { allowedSexes: ["colt_horse", "filly_mare", "gelding"], blackType: "any", maxStarts: null, maxClaimPrice: null, maxAge: null } });
    }
    if (path === "/api/claim-game/picks") {
      picksStarted.push(url.search);
      if (hang === "picks") await held;
      return json({ picks: [pick], nearMisses: [], updatedAt: "2026-12-25T18:00:00.000Z" });
    }
    if (path === "/api/claim-game/watchlist") return json({ watchlist: [] });
    if (path === "/api/claim-game/board") return json({ tiers: [], totalEntries: 0 });
    return json({});
  });
  return {
    picksStarted,
    release: () => {
      hang = "none";
      release();
    },
    recover: () => {
      failing = "none";
    },
  };
}

test("dashboard Claim Game widget waits past 8 seconds for slow status and Retry recovers from a 503", async ({ page }) => {
  test.setTimeout(30_000);
  const api = await install(page, "status");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  const widget = page.locator("#claim-game");
  await expect(widget.getByText("Loading Claim Game…")).toBeVisible();
  await page.waitForTimeout(9_000);
  await expect(widget.getByText("Claim Game couldn't be loaded.")).toHaveCount(0);

  api.release();
  await expect(widget.getByText("Timeout Standout")).toBeVisible();
});

test("dashboard Claim Game widget shows Retry on a 503 and reloads standouts", async ({ page }) => {
  test.setTimeout(30_000);
  const api = await install(page, "none", "status");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  const widget = page.locator("#claim-game");
  await expect(widget.getByText("Claim Game couldn't be loaded.")).toBeVisible({ timeout: 12_000 });
  await expect(widget.getByRole("link", { name: "Open Claim Game" })).toBeVisible();
  await expect(widget.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(widget.getByText("Loading Claim Game…")).toHaveCount(0);

  api.recover();
  await widget.getByRole("button", { name: "Retry" }).click();
  await expect(widget.getByText("Timeout Standout")).toBeVisible();
});

test("Claim Game still opens when status takes longer than 8 seconds", async ({ page }) => {
  test.setTimeout(30_000);
  const api = await install(page, "status");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/claim-game?tab=targets");
  await expect(page.getByText("Opening Claim Game…")).toBeVisible();
  await page.waitForTimeout(9_000);
  await expect(page.getByRole("heading", { name: "Claim Game didn't open" })).toHaveCount(0);
  await expect(page.getByText("Slow connection")).toHaveCount(0);
  api.release();
  await expect(page.getByRole("heading", { name: "My Targets" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Claim Game didn't open" })).toHaveCount(0);
  await expect(page.getByText("Can't reach Stayblz")).toHaveCount(0);
});

test("Claim Game shows Retry only after status is unavailable, then Retry opens the board", async ({ page }) => {
  test.setTimeout(30_000);
  const api = await install(page, "none", "status");
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Claim Game didn't open" })).toBeVisible({ timeout: 12_000 });
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(page.getByText("Opening Claim Game…")).toHaveCount(0);

  api.recover();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  await expect(page.getByText("Timeout Standout")).toBeVisible();
});

test("weekly picks still open when the picks read takes longer than 8 seconds", async ({ page }) => {
  test.setTimeout(30_000);
  const api = await install(page, "picks");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/claim-game");
  await expect(page.getByText("Loading this week's picks…")).toBeVisible();
  await page.waitForTimeout(9_000);
  await expect(page.getByRole("heading", { name: "Claim Game didn't open" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
  api.release();
  await expect(page.getByText("Timeout Standout")).toBeVisible();
});

test("weekly picks start before remote scout rules return", async ({ page }) => {
  const api = await install(page, "preferences");
  await page.goto("/claim-game");
  await expect.poll(() => api.picksStarted.length).toBeGreaterThan(0);
  await expect(page.getByText("Timeout Standout")).toBeVisible();
  api.release();
});
