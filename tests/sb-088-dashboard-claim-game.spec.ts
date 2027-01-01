/**
 * SB-088: /dashboard Claim Game standouts should not fail on first load after idle
 * (expired cookie during startup session restore, mid-session 401 refresh, or slow cold picks),
 * while still showing "Claim Game couldn't be loaded." + Retry on real persistent failures.
 */
import { expect, test, type Page, type Route } from "@playwright/test";

const member = { id: "member-sb088", username: "member", displayName: "Racing Member", role: "member" };

const pick = {
  id: "sb088-1",
  horseName: "Morning Standout",
  track: "Oaklawn Park",
  raceNumber: 5,
  raceDate: "2026-12-27",
  claimingPrice: 12500,
  claimingLabel: "CLAIM FOR $12,500",
  sex: "F",
};

type Mode = "restore-race" | "mid-session-401" | "slow-picks" | "fail-503";

async function installDashboardMocks(page: Page, mode: Mode) {
  let sessionRestored = mode !== "restore-race";
  let refreshed = false;
  let failing = mode === "fail-503";
  let claimCallsBeforeRestore = 0;
  let status401s = 0;
  let picks401s = 0;
  let releaseSlowPicks = () => {};
  const slowPicksGate = new Promise<void>((resolve) => {
    releaseSlowPicks = resolve;
  });

  await page.addInitScript((cachedMember) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(cachedMember));
  }, member);

  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });

    if (path === "/api/auth/session") {
      if (mode === "restore-race") {
        await new Promise((resolve) => setTimeout(resolve, 700));
        sessionRestored = true;
      }
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/auth/refresh") {
      refreshed = true;
      return json({ user: member });
    }
    if (path === "/api/auth/me") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/ai/status") return json({ available: false });
    if (path === "/api/health") return json({ ok: true });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/overview") {
      return json({
        today: "2026-12-27",
        building: false,
        updatedAt: null,
        coverage: { from: "2026-11-27", to: "2026-12-29" },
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
    if (path === "/api/public/racing-overview") return json({ sections: { notes: [] }, fetchedAt: "2026-12-27T06:00:00Z" });

    if (path === "/api/claim-game/status") {
      if (mode === "restore-race" && !sessionRestored) {
        claimCallsBeforeRestore += 1;
        return json({ error: "Sign in to continue." }, 401);
      }
      if (mode === "mid-session-401" && !refreshed) {
        status401s += 1;
        return json({ error: "Your session expired." }, 401);
      }
      return json({ available: true, hasAccess: true, hasConsent: true, hasPaymentMethod: true, complimentary: false });
    }

    if (path === "/api/claim-game/picks") {
      if (mode === "restore-race" && !sessionRestored) {
        claimCallsBeforeRestore += 1;
        return json({ error: "Sign in to continue." }, 401);
      }
      if (mode === "mid-session-401" && !refreshed) {
        picks401s += 1;
        return json({ error: "Your session expired." }, 401);
      }
      if (failing) {
        return json({ error: "Stayblz is busy right now." }, 503);
      }
      if (mode === "slow-picks") {
        await slowPicksGate;
      }
      return json({ picks: [pick], nearMisses: [], updatedAt: "2026-12-27T06:00:00.000Z" });
    }

    if (path === "/api/claim-game/watchlist") return json({ watchlist: [] });
    if (path === "/api/claim-game/board") return json({ tiers: [], totalEntries: 0 });
    return json({});
  });

  return {
    getClaimCallsBeforeRestore: () => claimCallsBeforeRestore,
    getStatus401s: () => status401s,
    getPicks401s: () => picks401s,
    releaseSlowPicks,
    recover: () => {
      failing = false;
    },
  };
}

test("SB-088: /dashboard waits for startup session restore instead of hitting 401s on Claim Game", async ({ page }) => {
  const api = await installDashboardMocks(page, "restore-race");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");

  const section = page.locator("#claim-game");
  await expect(section.getByText("Morning Standout")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("Claim Game couldn't be loaded.")).toHaveCount(0);
  expect(api.getClaimCallsBeforeRestore()).toBe(0);
});

test("SB-088: /dashboard recovers from mid-session 401s after refresh without showing error", async ({ page }) => {
  const api = await installDashboardMocks(page, "mid-session-401");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");

  const section = page.locator("#claim-game");
  await expect(section.getByText("Morning Standout")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("Claim Game couldn't be loaded.")).toHaveCount(0);
  expect(api.getStatus401s()).toBeGreaterThanOrEqual(1);
  expect(api.getPicks401s()).toBeGreaterThanOrEqual(1);
});

test("SB-088: /dashboard Claim Game keeps loading past 8s for slow cold picks and renders standouts", async ({ page }) => {
  test.setTimeout(30_000);
  const api = await installDashboardMocks(page, "slow-picks");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");

  const section = page.locator("#claim-game");
  await expect(section.getByText("Loading Claim Game…")).toBeVisible();
  await page.waitForTimeout(9_000);
  await expect(page.getByText("Claim Game couldn't be loaded.")).toHaveCount(0);
  api.releaseSlowPicks();
  await expect(section.getByText("Morning Standout")).toBeVisible({ timeout: 10_000 });
});

test("SB-088: /dashboard Claim Game still shows clean fallback and Retry on persistent 503", async ({ page }) => {
  const api = await installDashboardMocks(page, "fail-503");
  await page.setViewportSize({ width: 500, height: 900 });
  await page.goto("/dashboard");

  const section = page.locator("#claim-game");
  await expect(section.getByText("Claim Game couldn't be loaded.")).toBeVisible({ timeout: 10_000 });
  await expect(section.getByRole("link", { name: "Open Claim Game" })).toBeVisible();
  await expect(section.getByRole("button", { name: "Retry" })).toBeVisible();

  api.recover();
  await section.getByRole("button", { name: "Retry" }).click();
  await expect(section.getByText("Morning Standout")).toBeVisible({ timeout: 10_000 });
});
