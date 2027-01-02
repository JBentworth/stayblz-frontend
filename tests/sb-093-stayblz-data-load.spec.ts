import { test, expect, type Page } from "@playwright/test";

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const sampleMeetings = (date: string) => ({
  from: date,
  to: date,
  partial: false,
  meetings: [
    {
      date,
      raceCode: "gallops",
      timezone: "America/Los_Angeles",
      track: "Santa Anita Park",
      slug: "santa-anita-park",
      country: "us",
      abandoned: false,
      races: [
        {
          number: 1,
          name: "Santa Anita Opener",
          distance: "6f",
          raceClass: "MSW",
          abandoned: false,
          startTime: `${date}T20:00:00Z`,
          timezone: "America/Los_Angeles",
          runners: 8,
        },
      ],
    },
  ],
});

async function setupSignedInShell(page: Page, opts?: { sessionDelayMs?: number; hangFeatures?: boolean }) {
  const user = { id: "u-sb093", email: "jason@stayblz.com", name: "Jason Berry", role: "admin" };
  await page.addInitScript((u) => {
    localStorage.setItem("stayblz.token", "dev-token");
    localStorage.setItem("stayblz.sessionHint", "in");
    localStorage.setItem("stayblz.userSnapshot", JSON.stringify(u));
    sessionStorage.clear();
  }, user);

  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    if (p === "/api/auth/session" || p === "/api/auth/me") {
      if (opts?.sessionDelayMs) await new Promise((r) => setTimeout(r, opts.sessionDelayMs));
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user }) });
    }
    if (p === "/api/features") {
      if (opts?.hangFeatures) {
        // Keep pending to simulate a stalled /api/features response
        return new Promise(() => {});
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ features: {} }) });
    }
    if (p === "/api/stayblz-data/formfav/status") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ enabled: true }) });
    }
    if (p === "/api/notifications/alerts") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [], unread: 0 }) });
    }
    if (p === "/api/workspaces") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ workspaces: [] }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
}

test("SB-093: /stayblz-data does not hang in skeleton when /api/features stalls", async ({ page }) => {
  const date = today();
  await setupSignedInShell(page, { hangFeatures: true });
  await page.route("**/api/stayblz-data/formfav/meetings*", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sampleMeetings(date)) }),
  );

  await page.goto("/stayblz-data");
  // Must unlock within the 2.5s feature fallback and render Santa Anita Park well under 10s
  await expect(page.getByText("Santa Anita Park")).toBeVisible({ timeout: 8_000 });
});

test("SB-093: slow meetings load offers immediate Retry and recovers cleanly", async ({ page }) => {
  const date = today();
  await setupSignedInShell(page);
  let calls = 0;
  await page.route("**/api/stayblz-data/formfav/meetings*", async (route) => {
    calls += 1;
    if (calls === 1) {
      // Stall the first attempt long enough to trigger the 6s immediate Retry notice
      await new Promise((r) => setTimeout(r, 25_000));
      return route.abort();
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sampleMeetings(date)) });
  });

  await page.goto("/stayblz-data");
  await expect(page.getByText("Loading meetings…")).toBeVisible({ timeout: 4_000 });
  const retryBtn = page.getByRole("button", { name: "Retry" });
  await expect(retryBtn).toBeVisible({ timeout: 10_000 });
  await retryBtn.click();
  await expect(page.getByText("Santa Anita Park")).toBeVisible({ timeout: 6_000 });
  expect(calls).toBeGreaterThanOrEqual(2);
});

test("SB-093: /stayblz-data defers FormFav requests until startup session restore finishes", async ({ page }) => {
  const date = today();
  let sessionDone = false;
  const prematureCalls: string[] = [];

  await setupSignedInShell(page);
  await page.route("**/api/auth/session", async (route) => {
    await new Promise((r) => setTimeout(r, 450));
    sessionDone = true;
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user: { id: "u-sb093", email: "jason@stayblz.com", name: "Jason Berry", role: "admin" } }),
    });
  });
  await page.route("**/api/stayblz-data/formfav/meetings*", (route) => {
    if (!sessionDone) prematureCalls.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sampleMeetings(date)) });
  });

  await page.goto("/stayblz-data");
  await expect(page.getByText("Santa Anita Park")).toBeVisible({ timeout: 8_000 });
  expect(prematureCalls).toEqual([]);
});

test("SB-093: Track Bias detail error offers working Try again", async ({ page }) => {
  const date = today();
  await setupSignedInShell(page);
  await page.route("**/api/stayblz-data/formfav/meetings*", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(sampleMeetings(date)) }),
  );
  await page.route("**/api/stayblz-data/formfav/race?*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        form: {
          date,
          track: "Santa Anita Park",
          raceNumber: 1,
          raceName: "Santa Anita Opener",
          distance: "1207m",
          condition: "Fast",
          weather: "Clear",
          raceClass: "MSW",
          abandoned: false,
          startTime: `${date}T20:00:00Z`,
          timezone: "America/Los_Angeles",
          prizeMoney: "65000",
          numberOfRunners: 1,
          runners: [
            { number: 1, name: "Fast Runner", jockey: "Joel Rosario", trainer: "Bob Baffert", weight: 122, claim: null, barrier: 1, age: 3, sex: "Colt", sire: null, dam: null, careerPrizeMoney: null, form: "1", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
          ],
        },
        predictions: null,
        results: null,
      }),
    }),
  );
  let biasCalls = 0;
  await page.route("**/api/stayblz-data/formfav/track-bias/*", (route) => {
    biasCalls += 1;
    if (biasCalls === 1) {
      return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Upstream track bias error" }) });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        venue: "Santa Anita Park",
        raceCode: "gallops",
        totalRaces: 42,
        expectedWinRate: 0.125,
        strongestBarrier: 2,
        weakestBarrier: 9,
        biasStrength: "moderate",
        barriers: [{ barrierNumber: 2, starts: 42, wins: 8, winRate: 0.19, placeRate: 0.45, advantage: 0.065 }],
        distances: [],
      }),
    });
  });

  await page.goto("/stayblz-data");
  await expect(page.getByText("Santa Anita Park")).toBeVisible({ timeout: 8_000 });
  await page.getByRole("button", { name: /Santa Anita Park/i }).first().click();
  await page.getByRole("button", { name: /Santa Anita Opener/i }).first().click();
  await page.getByRole("button", { name: /Track bias/i }).first().click();
  const tryAgain = page.getByRole("dialog").getByRole("button", { name: "Try again" });
  await expect(tryAgain).toBeVisible({ timeout: 6_000 });
  await tryAgain.click();
  await expect(page.getByText(/42 races/i)).toBeVisible({ timeout: 6_000 });
  expect(biasCalls).toBe(2);
});
