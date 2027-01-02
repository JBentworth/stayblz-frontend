import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { mockWorkspace } from "./workspace-fixture";

const HORSE_PATH = "/h/gallops%7CSneak%20Preview";
const RACE_ID = "gallops:2027-01-01:gulfstream:6";
const RACE_PATH = `/races/${encodeURIComponent(RACE_ID)}`;
const VIDEO_ID = "k_YhG8gPzZA";

const video = {
  videoId: VIDEO_ID,
  startSec: null,
  endSec: null,
  paradeStartSec: null,
  paradeEndSec: null,
  segments: [{ type: "race", startSec: null, endSec: null }],
  sourceType: "per_race_replay",
  confidence: 0.9,
  embedUrl: `https://www.youtube-nocookie.com/embed/${VIDEO_ID}`,
  watchUrl: `https://www.youtube.com/watch?v=${VIDEO_ID}`,
  title: "Gulfstream Park January 1, 2026 Race 6",
};

const pastRaces = {
  horse: { code: "gallops", name: "Sneak Preview", horseKey: "gallops|sneak preview", profilePath: "/h/gallops|Sneak%20Preview" },
  total: 2,
  limit: 20,
  offset: 0,
  hasMore: false,
  races: [
    {
      date: "2027-01-01",
      track: "Gulfstream Park",
      raceNumber: 6,
      race: "Starter Optional Claiming",
      finish: 4,
      fieldSize: 9,
      jockey: "Leonel Reyes",
      trainer: "Mark Passley",
      purse: 30000,
      raceId: RACE_ID,
      video,
    },
    {
      date: "2026-11-26",
      track: "Gulfstream Park",
      raceNumber: 8,
      race: "Allowance Optional Claiming",
      finish: 6,
      fieldSize: 8,
      raceId: "gallops:2026-11-26:gulfstream:8",
      video: null,
    },
  ],
};

const raceWatch = {
  raceId: RACE_ID,
  code: "gallops",
  track: "Gulfstream Park",
  date: "2027-01-01",
  raceNumber: 6,
  postTime: "2027-01-01T19:47:00.000Z",
  raceType: "Starter Optional Claiming",
  raceName: "Starter Optional Claiming",
  distance: "1m",
  surface: "Dirt",
  purse: 30000,
  fieldSize: 9,
  video,
  runners: [
    { postPosition: 1, program: "1", horseName: "Other Horse", horseKey: "gallops|other horse", profilePath: "/h/gallops|Other%20Horse", jockey: "A Rider", trainer: "A Trainer", morningLine: "5-2", scratched: false, finish: 1 },
    { postPosition: 9, program: "9", horseName: "Sneak Preview", horseKey: "gallops|sneak preview", profilePath: "/h/gallops|Sneak%20Preview", jockey: "Leonel Reyes", trainer: "Mark Passley", morningLine: "6-1", scratched: false, finish: 4 },
    { postPosition: 3, program: "3", horseName: "Scratched Horse", scratched: true, finish: null, morningLine: "8-1", jockey: "", trainer: "" },
  ],
};

const searchPage = {
  query: "Sneak Preview",
  track: "Gulfstream Park",
  date: "2027-01-01",
  race: 6,
  limit: 20,
  offset: 0,
  total: 1,
  hasMore: false,
  horses: [{ name: "Sneak Preview", code: "gallops", horseKey: "gallops|sneak preview", lastDate: "2027-01-01", starts: 1, wins: 0, profilePath: "/h/gallops|Sneak%20Preview" }],
  results: [{ date: "2027-01-01", track: "Gulfstream Park", raceNumber: 6, race: "Starter Optional Claiming", code: "gallops", horseName: "Sneak Preview", horseKey: "gallops|sneak preview", finish: 4, fieldSize: 9, purse: 30000, raceId: RACE_ID, video: { videoId: VIDEO_ID } }],
};

async function mockPublic(page: Page) {
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<html><body>YouTube embed</body></html>" }));
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    if (path === "/api/auth/session") return route.fulfill({ json: { user: null } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/public/racing-horses/past-races") return route.fulfill({ json: pastRaces });
    if (path === `/api/public/racing-horses/races/${RACE_ID}` || path === `/api/public/racing-horses/races/${encodeURIComponent(RACE_ID)}`) {
      return route.fulfill({ json: raceWatch });
    }
    if (path.startsWith("/api/public/racing-horses/races/")) return route.fulfill({ status: 404, json: { error: "That race isn't on file." } });
    if (path === "/api/search/past-races") return route.fulfill({ json: searchPage });
    if (path.includes("/share") || path.includes("/history")) {
      return route.fulfill({
        json: {
          horse: { id: "gallops|Sneak Preview", name: "Sneak Preview", breed: "Thoroughbred", code: "gallops" },
          name: "Sneak Preview",
          code: "gallops",
          races: [],
        },
      });
    }
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

async function mockSignedIn(page: Page) {
  await mockWorkspace(page);
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<html><body>YouTube embed</body></html>" }));
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    }
    if (path === "/api/features") return route.fulfill({ json: { horsePageHistory1223: true } });
    if (path === "/api/public/racing-horses/past-races") return route.fulfill({ json: pastRaces });
    if (path === `/api/public/racing-horses/races/${RACE_ID}` || path === `/api/public/racing-horses/races/${encodeURIComponent(RACE_ID)}` || decodeURIComponent(path).endsWith(RACE_ID)) {
      return route.fulfill({ json: raceWatch });
    }
    if (path.startsWith("/api/public/racing-horses/races/")) return route.fulfill({ status: 404, json: { error: "That race isn't on file." } });
    if (path === "/api/search/past-races") return route.fulfill({ json: searchPage });
    if (path === "/api/community/search") return route.fulfill({ json: { people: [], horses: [] } });
    if (path === "/api/public/racing/search") return route.fulfill({ json: { horses: [] } });
    if (path === "/api/my-racing/virtual") return route.fulfill({ json: { horses: [], limit: 50 } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/tv/youtube") return route.fulfill({ json: { channels: [], videos: [] } });
    if (path === "/api/tv/replays") return route.fulfill({ json: { replays: [] } });
    if (path === "/api/tv/rows") return route.fulfill({ json: { rows: [] } });
    if (path.includes("/formfav/") || path.includes("/older")) return route.fulfill({ json: { records: [], horses: [], total: 0 } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

test("Sneak Preview's profile lists the Gulfstream past race and Video button", async ({ page }) => {
  await mockPublic(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(HORSE_PATH);
  await expect(page.getByRole("heading", { name: "Sneak Preview" })).toBeVisible();
  await expect(page.locator(".rx-past")).toBeVisible();
  await expect(page.locator(".rx-past")).toContainText("Gulfstream Park");
  await expect(page.locator(".rx-past")).toContainText("Race 6");
  await expect(page.locator(".rx-past")).toContainText("Starter Optional Claiming");
  await expect(page.locator(".rx-past")).toContainText("4th of 9");
  await expect(page.getByRole("link", { name: /Watch Gulfstream Park race 6 replay/i })).toBeVisible();
  await expect(page.locator(".rx-past")).not.toContainText("Speed Figure");
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: "/opt/cursor/artifacts/sneak-preview-past-races-390.png", fullPage: true });
  await page.getByRole("link", { name: /Watch Gulfstream Park race 6 replay/i }).click();
  await expect(page).toHaveURL(new RegExp("/races/"));
  await expect(page.locator("iframe.rx-embed")).toHaveAttribute("src", new RegExp(`youtube-nocookie\\.com/embed/${VIDEO_ID}`));
});

test("the race watch page plays the official embed and shows the field", async ({ page }) => {
  await mockPublic(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(RACE_PATH);
  await expect(page.getByRole("heading", { name: /Gulfstream Park/ })).toBeVisible();
  await expect(page.getByText("Starter Optional Claiming")).toBeVisible();
  await expect(page.getByText("Dirt")).toBeVisible();
  const embed = page.locator("iframe.rx-embed");
  await expect(embed).toHaveAttribute("src", `https://www.youtube-nocookie.com/embed/${VIDEO_ID}?playsinline=1&rel=0`);
  await expect(page.getByRole("heading", { name: "Full field" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sneak Preview" })).toHaveAttribute("href", /\/h\//);
  await expect(page.getByText("Leonel Reyes")).toBeVisible();
  await expect(page.getByText("Mark Passley")).toBeVisible();
  await expect(page.getByText("ML 6-1")).toBeVisible();
  await expect(page.getByText("ML 8-1 · Scratched")).toBeVisible();
  await expect(page.getByText("4th").first()).toBeVisible();
  await expect(page.getByText("TV Pass")).toHaveCount(0);
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: "/opt/cursor/artifacts/sneak-preview-race-watch-390.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: "/opt/cursor/artifacts/sneak-preview-race-watch-1440.png", fullPage: true });
});

test("search finds Sneak Preview and the Gulfstream past race", async ({ page }) => {
  await mockSignedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Notifications" })).toBeVisible();
  const toggle = page.getByRole("button", { name: "Open search" });
  if (await toggle.isVisible()) await toggle.click();
  const search = page.getByRole("combobox", { name: "Search members, horses and racing records" });
  await expect(search).toBeVisible();
  await search.fill("Sneak Preview");
  await expect(page.getByRole("group", { name: "Horses with past races" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Past races", exact: true })).toContainText("Gulfstream Park");
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: "/opt/cursor/artifacts/sneak-preview-search-390.png" });
  await page.getByRole("group", { name: "Past races", exact: true }).getByText("Sneak Preview").click();
  await expect(page).toHaveURL(new RegExp("/races/"));
  await expect(page.locator("iframe.rx-embed")).toHaveAttribute("src", new RegExp(VIDEO_ID));
});

test("Stayblz TV search finds the past race and has no paywall", async ({ page }) => {
  await mockSignedIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tv");
  const box = page.getByRole("searchbox", { name: /Search for a horse/i });
  await expect(box).toHaveAttribute("placeholder", /Find a horse/);
  await box.fill("Sneak Preview");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Horses and results" })).toBeVisible();
  await expect(page.locator(".rx-search")).toContainText("Gulfstream Park");
  await expect(page.getByText("TV Pass")).toHaveCount(0);
  await mkdir("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: "/opt/cursor/artifacts/sneak-preview-tv-search-390.png", fullPage: true });
  await page.locator(".rx-search-races a").first().click();
  await expect(page).toHaveURL(new RegExp("/races/"));
});

test("an older past race with no detail still opens a fallback watch page", async ({ page }) => {
  await mockPublic(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(HORSE_PATH);
  await expect(page.locator(".rx-past")).toContainText("Race 8");
  await page.locator(".rx-past-row").filter({ hasText: "Race 8" }).click();
  await expect(page).toHaveURL(new RegExp("/races/"));
  await expect(page.getByRole("heading", { name: /Gulfstream Park/ })).toBeVisible();
  await expect(page.getByText("Allowance Optional Claiming")).toBeVisible();
  await expect(page.getByText("6th of 8")).toBeVisible();
  await expect(page.getByText("Full field not available for this race")).toBeVisible();
  await expect(page.getByText("isn't on file")).toHaveCount(0);
  await expect(page.getByText("Replay not available yet")).toBeVisible();
});

test("a bare older race URL still renders from the race id", async ({ page }) => {
  await mockPublic(page);
  await page.goto("/races/gallops%3A2026-11-26%3Agulfstream%3A8");
  await expect(page.getByRole("heading", { name: /Gulfstream/ })).toBeVisible();
  await expect(page.getByText("Full field not available for this race")).toBeVisible();
  await expect(page.getByText("isn't on file")).toHaveCount(0);
});

test("a race with no video still shows the field", async ({ page }) => {
  await mockPublic(page);
  await page.route("**/api/public/racing-horses/races/**", (route) =>
    route.fulfill({ json: { ...raceWatch, video: null } }),
  );
  await page.goto(RACE_PATH);
  await expect(page.getByText("Replay not available yet")).toBeVisible();
  await expect(page.locator("iframe.rx-embed")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sneak Preview" })).toBeVisible();
});
