import { test, expect, type Page } from "@playwright/test";

// Verify that opening a meeting or race on Entries & Results (/stayblz-data) and clicking out
// (X, backdrop, in-page Back, header Back, or browser Back) keeps the user on Entries & Results
// in their saved scroll spot instead of routing back to /dashboard.

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const TRACKS = [
  "Aqueduct",
  "Belmont Park",
  "Churchill Downs",
  "Del Mar",
  "Fair Grounds",
  "Golden Gate Fields",
  "Gulfstream Park",
  "Keeneland",
  "Laurel Park",
  "Monmouth Park",
  "Oaklawn Park",
  "Parx Racing",
  "Santa Anita Park",
  "Saratoga",
  "Tampa Bay Downs",
  "Turfway Park",
];

const meetingRace = (number: number) => ({
  number,
  name: `Race ${number} Allowance`,
  distance: "6f",
  raceClass: "ALW",
  abandoned: false,
  startTime: `${today()}T2${number}:00:00Z`,
  timezone: "America/Los_Angeles",
  runners: 6,
});

function meetingsBody(url: URL) {
  const from = url.searchParams.get("from") ?? today();
  const to = url.searchParams.get("to") ?? from;
  const date = from;
  return {
    from,
    to,
    partial: false,
    meetings: TRACKS.map((track) => ({
      date,
      raceCode: "gallops",
      timezone: "America/Los_Angeles",
      track,
      slug: track.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      country: "us",
      abandoned: false,
      races: [meetingRace(1), meetingRace(2), meetingRace(3)],
    })),
  };
}

function raceBody(trackSlug: string, number: number) {
  const track = TRACKS.find((t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-") === trackSlug) ?? trackSlug;
  return {
    form: {
      date: today(),
      track,
      raceNumber: number,
      raceName: `Race ${number} Allowance`,
      distance: "1200m",
      condition: "Fast",
      weather: "Clear",
      raceClass: "ALLOWANCE",
      abandoned: false,
      startTime: `${today()}T20:00:00Z`,
      timezone: "America/Los_Angeles",
      prizeMoney: "76000",
      numberOfRunners: 2,
      runners: [
        { number: 1, name: "Fast Runner", jockey: "Juan Hernandez", trainer: "Bob Baffert", weight: 122, barrier: 1, age: 3, sex: "Colt", sire: null, dam: null, careerPrizeMoney: null, form: "1", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
        { number: 2, name: "Steady Closer", jockey: "Flavien Prat", trainer: "Phil D'Amato", weight: 120, barrier: 2, age: 4, sex: "Gelding", sire: null, dam: null, careerPrizeMoney: null, form: "2", last20Starts: null, scratched: false, stats: null, speedMap: null, classProfile: null, badges: [] },
      ],
    },
    predictions: { confidence: "medium", modelVersion: "x", predictedAt: `${today()}T00:00:00Z`, runners: [{ number: 1, name: "Fast Runner", winProb: 0.4, placeProb: 0.7, rank: 1 }] },
    results: null,
  };
}

function resultsListBody() {
  return {
    from: today(),
    to: today(),
    days: [
      {
        date: today(),
        tracks: TRACKS.map((track) => ({
          track,
          slug: track.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          country: "us",
          raceCode: "gallops",
          breed: "thoroughbred",
          raceCount: 2,
          winners: [{ race: 1, horse: "Fast Runner", payout: "$4.20", label: "R1" }],
          races: [],
        })),
      },
    ],
  };
}

async function mockApi(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me") {
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Jason Berry", role: "member" } } });
    }
    if (path === "/api/features") {
      return route.fulfill({ json: { resultsArchive: true, entriesAhead: false } });
    }
    if (path === "/api/stayblz-data/formfav/status") return route.fulfill({ json: { enabled: true } });
    if (path === "/api/stayblz-data/formfav/meetings") return route.fulfill({ json: meetingsBody(url) });
    if (path === "/api/stayblz-data/formfav/race") {
      const n = Number(url.searchParams.get("race") ?? "1");
      return route.fulfill({ json: raceBody(url.searchParams.get("track") ?? "", n) });
    }
    if (path === "/api/stayblz-data/results") return route.fulfill({ json: resultsListBody() });
    if (path.startsWith("/api/stayblz-data/results/")) {
      return route.fulfill({
        json: {
          date: today(),
          track: "Santa Anita Park",
          slug: "santa-anita-park",
          code: "SA",
          country: "us",
          raceCode: "gallops",
          breed: "thoroughbred",
          raceCount: 0,
          winners: [],
          races: [],
        },
      });
    }
    if (path === "/api/tv/live" || path === "/api/tv/broadcasts") return route.fulfill({ json: { broadcasts: [] } });
    return route.fulfill({ json: {} });
  });
}

test("mobile 390x844: closing race and backing out of meeting stays on Entries and preserves scroll spot", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page);

  // Start on Dashboard, then navigate to Entries & Results (exact iPhone flow)
  await page.goto("/dashboard");
  await page.goto("/stayblz-data");
  await expect(page.getByRole("button", { name: /Santa Anita Park/i }).first()).toBeVisible();

  // Scroll down to Santa Anita Park and record scrollY
  const santaAnitaBtn = page.getByRole("button", { name: /Santa Anita Park/i }).first();
  await santaAnitaBtn.scrollIntoViewIfNeeded();
  const savedScroll = await page.evaluate(() => window.scrollY);
  expect(savedScroll).toBeGreaterThan(200);

  // Open Santa Anita Park meeting
  await santaAnitaBtn.click();
  await expect(page.getByRole("button", { name: /R1.*Race 1 Allowance/i })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/stayblz-data");
  expect(new URL(page.url()).searchParams.get("meeting")).toContain("santa-anita-park");

  // Open Race 1 modal
  await page.getByRole("button", { name: /R1.*Race 1 Allowance/i }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(new URL(page.url()).searchParams.get("race")).toBe("1");

  // Browser Back (iOS swipe-back) closes Race 1 modal and keeps us on Santa Anita Park races (NOT /dashboard)
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(new URL(page.url()).pathname).toBe("/stayblz-data");
  expect(new URL(page.url()).searchParams.get("meeting")).toContain("santa-anita-park");
  await expect(page.getByRole("button", { name: /R2.*Race 2 Allowance/i })).toBeVisible();

  // Open Race 2 modal, close via X button -> stays on Santa Anita Park races
  await page.getByRole("button", { name: /R2.*Race 2 Allowance/i }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(new URL(page.url()).pathname).toBe("/stayblz-data");
  expect(new URL(page.url()).searchParams.get("meeting")).toContain("santa-anita-park");

  // Tap mobile top-left header Back button -> returns to Entries list (NOT /dashboard) and restores scroll spot!
  await page.locator(".gx-mobile-back").click();
  await expect(page.getByRole("button", { name: /Aqueduct/i }).first()).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/stayblz-data");
  expect(new URL(page.url()).searchParams.get("meeting")).toBeNull();
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeGreaterThan(savedScroll - 60);

  // Open Santa Anita Park again and click in-page Back -> also returns to Entries list and restores scroll spot
  await santaAnitaBtn.click();
  await expect(page.getByRole("button", { name: /R1.*Race 1 Allowance/i })).toBeVisible();
  await page.locator(".sd-results-back").click();
  expect(new URL(page.url()).pathname).toBe("/stayblz-data");
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeGreaterThan(savedScroll - 60);
});

test("desktop 1280x800: Prev/Next race then close and Back stays on Entries and preserves scroll spot", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockApi(page);

  await page.goto("/dashboard");
  await page.goto("/stayblz-data");
  await expect(page.getByRole("button", { name: /Santa Anita Park/i }).first()).toBeVisible();

  const santaAnitaBtn = page.getByRole("button", { name: /Santa Anita Park/i }).first();
  await santaAnitaBtn.scrollIntoViewIfNeeded();
  const savedScroll = await page.evaluate(() => window.scrollY);
  expect(savedScroll).toBeGreaterThan(100);

  await santaAnitaBtn.click();
  await page.getByRole("button", { name: /R1.*Race 1 Allowance/i }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  // SB-089 Next race inside modal
  await page.getByRole("button", { name: "Next race" }).click();
  await expect(page.getByText(/Race 2 of 3/i)).toBeVisible();

  // Close with X -> stays on Santa Anita Park races
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(new URL(page.url()).pathname).toBe("/stayblz-data");
  expect(new URL(page.url()).searchParams.get("meeting")).toContain("santa-anita-park");

  // Desktop BackButton -> returns to Entries list (NOT /dashboard) with scroll restored
  await page.locator(".sb-back").last().click();
  expect(new URL(page.url()).pathname).toBe("/stayblz-data");
  expect(new URL(page.url()).searchParams.get("meeting")).toBeNull();
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeGreaterThan(savedScroll - 60);
});

test("mobile 390x844: Results track Back returns to Results list instead of /dashboard and restores scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page);

  await page.goto("/dashboard");
  await page.goto("/stayblz-data?view=results");
  await expect(page.getByRole("button", { name: /Santa Anita Park/i }).first()).toBeVisible();

  const santaAnitaBtn = page.getByRole("button", { name: /Santa Anita Park/i }).first();
  await santaAnitaBtn.scrollIntoViewIfNeeded();
  const savedScroll = await page.evaluate(() => window.scrollY);
  expect(savedScroll).toBeGreaterThan(200);

  await santaAnitaBtn.click();
  expect(new URL(page.url()).searchParams.get("track")).toBe("santa-anita-park");

  // Tap mobile header Back -> returns to Results list (NOT /dashboard) and restores scroll
  await page.locator(".gx-mobile-back").click();
  expect(new URL(page.url()).pathname).toBe("/stayblz-data");
  expect(new URL(page.url()).searchParams.get("view")).toBe("results");
  expect(new URL(page.url()).searchParams.get("track")).toBeNull();
  await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeGreaterThan(savedScroll - 60);
});
