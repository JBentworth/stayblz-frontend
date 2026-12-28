/**
 * Claim Game trainer names open a compact card, and My Targets can message or
 * copy a claim request. Fixture horses only.
 */
import { expect, test, type Page } from "@playwright/test";

const member = { id: "member", username: "member", displayName: "Racing Member", role: "member" };

const toddStayblz = {
  matched: true,
  userId: "todd",
  profileId: "todd",
  displayName: "Todd Pletcher",
  handle: null,
  profilePath: "/community/people/todd",
  messagePath: "/community/people/todd",
  chatStartPath: "/api/messages/people/todd/chat",
  canMessage: true,
};

const unmatched = {
  matched: false,
  userId: null,
  profileId: null,
  displayName: null,
  handle: null,
  profilePath: null,
  messagePath: null,
  chatStartPath: null,
  canMessage: false,
};

const toddStats = {
  starts: 3,
  wins: 1,
  places: 2,
  winPct: 33.3,
  itmPct: 66.7,
  claimingStarts: 3,
  claimingWins: 1,
  classDropStarts: 0,
};

const nessStats = {
  starts: 2,
  wins: 1,
  places: 1,
  winPct: 50,
  itmPct: 50,
  claimingStarts: 2,
  claimingWins: 1,
  classDropStarts: 0,
};

const matchedPick = {
  id: "claim-target",
  horseName: "Claim Target",
  sex: "mare",
  age: 5,
  claimingPrice: 25000,
  claimingLabel: "CLAIM FOR $25,000",
  sire: "Stay Sire",
  dam: "Stay Dam",
  pedigree: "Stay Sire × Stay Dam",
  track: "Laurel Park",
  raceNumber: 6,
  raceDate: "2026-12-27",
  postTimeLocal: "1:10 PM",
  postTimeZone: "ET",
  trainer: "Todd Pletcher",
  profilePath: "/h/ff_target",
  trainerTrackStats: toddStats,
  trainerStayblzMatched: true,
  trainerStayblz: toddStayblz,
  valueScore: 120,
  recordLine: "8 sts: 2-1-1",
};

const unmatchedPick = {
  id: "other-barn",
  horseName: "Other Barn",
  sex: "gelding",
  age: 6,
  claimingPrice: 10000,
  claimingLabel: "CLAIM FOR $10,000",
  track: "Laurel Park",
  raceNumber: 8,
  raceDate: "2026-12-27",
  postTimeLocal: "2:40 PM",
  postTimeZone: "ET",
  trainer: "Jamie Ness",
  profilePath: "/h/ff_other",
  trainerTrackStats: nessStats,
  trainerStayblzMatched: false,
  trainerStayblz: unmatched,
  valueScore: 90,
  recordLine: "11 sts: 3-2-1",
};

const picks = {
  picks: [matchedPick, unmatchedPick],
  weekStart: "2026-12-21",
  weekEnd: "2026-12-27",
  updatedAt: "2026-12-25T12:00:00.000Z",
};

const board = {
  standouts: [matchedPick, unmatchedPick],
  tiers: [{ label: "Claiming entries", entries: [matchedPick, unmatchedPick] }],
  totalEntries: 2,
};

const watchlist = {
  watchlist: [{
    id: "watch-target",
    horseName: "Claim Target",
    postTimeAlert: false,
    notes: "",
    entry: { ...matchedPick, status: "watching" },
  }],
};

const trainers = {
  track: "Laurel Park",
  matchedTrack: "Laurel Park",
  website: "https://www.marylandracing.com/",
  stayblzActiveCount: 1,
  trainers: [
    {
      name: "Todd A. Pletcher",
      phone: null,
      email: null,
      website: null,
      contactOnFile: false,
      stayblzMatched: true,
      stayblzActive: true,
      messageable: true,
      trackStats: toddStats,
      stayblz: toddStayblz,
    },
    {
      name: "Jamie Ness",
      phone: "410-555-0100",
      email: "jamie@example.test",
      website: null,
      contactOnFile: true,
      stayblzMatched: false,
      stayblzActive: false,
      messageable: false,
      trackStats: nessStats,
      stayblz: unmatched,
    },
    {
      name: "Quiet Trainer",
      phone: null,
      email: null,
      website: null,
      contactOnFile: false,
      stayblzMatched: false,
      stayblzActive: false,
      messageable: false,
      trackStats: { starts: 0, wins: 0, places: 0, winPct: null, itmPct: null, claimingStarts: 0, claimingWins: 0, classDropStarts: 0 },
      stayblz: unmatched,
    },
  ],
};

function trainerCard(trainer: string) {
  const matched = /pletcher/i.test(trainer);
  return {
    trainer: matched ? "Todd A. Pletcher" : trainer,
    requestedTrainer: trainer,
    track: "Laurel Park",
    matchedTrack: "Laurel Park",
    trackStats: matched ? toddStats : nessStats,
    overallStats: matched ? { ...toddStats, starts: 4, wins: 2, winPct: 50, itmPct: 75 } : nessStats,
    poolHorses: matched
      ? [
          { id: "claim-target", horseKey: "claim-target", horseName: "Claim Target", track: "Laurel Park", raceNumber: 6, raceDate: "2026-12-27", claimingPrice: 25000, horseLink: "https://stayblz-app.com/h/ff_target", profilePath: "/h/ff_target" },
          { id: "second-claim", horseKey: "second-claim", horseName: "Second Claim", track: "Laurel Park", raceNumber: 7, raceDate: "2026-12-27", claimingPrice: 15000, horseLink: "https://stayblz-app.com/h/ff_second", profilePath: "/h/ff_second" },
        ]
      : [
          { id: "other-barn", horseKey: "other-barn", horseName: "Other Barn", track: "Laurel Park", raceNumber: 8, raceDate: "2026-12-27", claimingPrice: 10000, horseLink: "https://stayblz-app.com/h/ff_other", profilePath: "/h/ff_other" },
        ],
    stayblz: matched ? toddStayblz : unmatched,
    updatedAt: "2026-12-25T12:00:00.000Z",
  };
}

async function install(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { claimGameTrackTrainers: true } });
    if (path === "/api/ai/status") {
      return route.fulfill({ json: { available: true, configured: true, complimentary: true, hasConsent: true, subscribed: true } });
    }
    if (path === "/api/claim-game/status") {
      return route.fulfill({
        json: {
          available: true,
          hasAccess: true,
          hasConsent: true,
          hasPaymentMethod: true,
          complimentary: false,
          priceCents: 9900,
          priceFormatted: "$99",
          interval: "month",
        },
      });
    }
    if (path === "/api/claim-game/picks") return route.fulfill({ json: picks });
    if (path === "/api/claim-game/preferences") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/claim-game/board") return route.fulfill({ json: board });
    if (path === "/api/claim-game/profile") return route.fulfill({ json: { profile: {} } });
    if (path === "/api/claim-game/watchlist") return route.fulfill({ json: watchlist });
    if (path === "/api/claim-game/track-trainers") return route.fulfill({ json: trainers });
    if (path === "/api/claim-game/trainer-card") {
      return route.fulfill({ json: trainerCard(url.searchParams.get("trainer") ?? "") });
    }
    if (path === "/api/messages/people/todd/chat" && method === "POST") {
      return route.fulfill({ json: { conversation: { id: "chat-todd" } } });
    }
    if (path === "/api/messages/chat-todd/messages" && method === "POST") {
      return route.fulfill({ json: { message: { id: "m1" } } });
    }
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ json: {} });
  });
}

async function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

async function openBoard(page: Page) {
  await page.goto("/claim-game");
  await expect(page.getByRole("heading", { name: "Top 20 Value Picks of the Week" })).toBeVisible();
  await expect(page.locator(".cg-pick-name").filter({ hasText: "Claim Target" })).toBeVisible();
}

test("pick cards show a tappable trainer, track badge, and Stayblz mark", async ({ page }) => {
  await install(page);
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await openBoard(page);
    const card = page.locator(".cg-pick").filter({ hasText: "Claim Target" });
    await expect(card.getByRole("button", { name: "Todd Pletcher" })).toBeVisible();
    await expect(card.locator(".cg-trainer-stat")).toHaveText("33% W · 67% ITM");
    await expect(card.locator(".cg-trainer-line .cg-trainer-stayblz")).toHaveText("Stayblz");
    const other = page.locator(".cg-pick").filter({ hasText: "Other Barn" });
    await expect(other.getByRole("button", { name: "Jamie Ness" })).toBeVisible();
    await expect(other.locator(".cg-trainer-line .cg-trainer-stayblz")).toHaveCount(0);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
  }
});

test("compact trainer card covers a Stayblz match and a trainer who is not on Stayblz", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await install(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openBoard(page);

  await page.locator(".cg-pick").filter({ hasText: "Claim Target" }).getByRole("button", { name: "Todd Pletcher" }).click();
  const matched = page.getByRole("dialog", { name: "Todd Pletcher trainer card" });
  await expect(matched).toBeVisible();
  await expect(matched.getByRole("region", { name: "At Laurel Park" })).toBeVisible();
  await expect(matched.getByRole("region", { name: "At Laurel Park" }).getByText("Starts")).toBeVisible();
  await expect(matched.getByRole("link", { name: "Second Claim" })).toHaveAttribute("href", "/h/ff_second");
  await expect(matched.getByRole("button", { name: "Message on Stayblz" })).toBeVisible();
  await expect(matched.getByRole("button", { name: "Share / Copy Claim Request" })).toBeVisible();
  await expect(matched.getByText(/I'd like to drop a claim on Claim Target/)).toBeVisible();
  await expect(matched.getByText(/https:\/\/stayblz-app.com\/h\/ff_target/)).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  await matched.getByRole("button", { name: "Share / Copy Claim Request" }).click();
  await expect(matched.getByRole("status")).toHaveText(/Claim request copied|Claim request shared/);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Claim Target");
  expect(copied).toContain("Laurel Park");
  expect(copied).toContain("Race 6");
  expect(copied).toContain("CLAIM FOR $25,000");
  await matched.getByRole("button", { name: "Close" }).click();

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator(".cg-pick").filter({ hasText: "Other Barn" }).getByRole("button", { name: "Jamie Ness" }).click();
  const missed = page.getByRole("dialog", { name: "Jamie Ness trainer card" });
  await expect(missed).toBeVisible();
  await expect(missed.getByRole("button", { name: "Message on Stayblz" })).toHaveCount(0);
  await expect(missed.getByText("This trainer isn't on Stayblz yet.")).toBeVisible();
  await expect(missed.getByRole("button", { name: "Share / Copy Claim Request" })).toBeVisible();
  await expect(missed.getByRole("button", { name: "Need a trainer at Laurel Park to drop this claim?" })).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(1);
});

test("My Targets trainer drawer pins Stayblz trainers, filters names, and can message or copy", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await install(page);
  await page.goto("/claim-game");
  await page.getByRole("tab", { name: /My Targets/ }).click();
  await expect(page.getByRole("heading", { name: "My Targets" })).toBeVisible();
  const target = page.locator(".cg-target").filter({ hasText: "Claim Target" });
  await target.locator(".cg-track-trainers summary").click();
  await expect(target.getByPlaceholder("Search trainer names")).toBeVisible();
  await expect(target.locator(".cg-track-trainers-section").filter({ hasText: "On Stayblz" })).toBeVisible();
  await expect(target.locator(".cg-track-trainer-name").first()).toHaveText("Todd A. Pletcher");
  await expect(target.locator(".cg-track-trainer-stats").first()).toContainText("3 starts");
  await expect(target.getByRole("button", { name: "Message on Stayblz" })).toBeVisible();
  await expect(target.getByRole("link", { name: "410-555-0100" })).toBeVisible();

  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    expect(await overflow(page)).toBeLessThanOrEqual(1);
  }

  await target.getByPlaceholder("Search trainer names").fill("ness");
  await expect(target.locator(".cg-track-trainer-name")).toHaveCount(1);
  await expect(target.locator(".cg-track-trainer-name")).toHaveText("Jamie Ness");
  await expect(target.getByRole("button", { name: "Message on Stayblz" })).toHaveCount(0);
  await target.getByRole("button", { name: "Share / Copy Claim Request" }).click();
  await expect(target.getByRole("status")).toHaveText(/Copied|Shared/);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Claim Target");
  expect(copied).toContain("Jamie Ness");

  await target.getByPlaceholder("Search trainer names").fill("");
  await target.getByRole("button", { name: "Message on Stayblz" }).click();
  await expect(page).toHaveURL(/\/messages\/chat-todd/);
});
