import { expect, test } from "@playwright/test";
import { workoutPreviewMeta } from "../src/tv/workoutShare";

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const POSTER = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#163423"/><stop offset="1" stop-color="#0b1f14"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/><ellipse cx="280" cy="200" rx="110" ry="46" fill="#e7f3ec"/><circle cx="400" cy="158" r="32" fill="#e7f3ec"/><text x="36" y="320" fill="#d7efe4" font-size="32" font-family="sans-serif">Harbor Light</text></svg>')}`;

const clip = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id,
  title,
  description: "Harbor Light works a quarter in 21.4.",
  posterUrl: POSTER,
  youtubeId: "abcdefghijk",
  sourceName: "Los Alamitos Race Course",
  sourceUrl: "https://losalamitos.com/",
  track: "Los Alamitos",
  breed: "Quarter Horse",
  date: "2026-12-12",
  time: "21.4",
  gate: "4",
  trainer: "A. Smith",
  sire: "North Ledger",
  dam: "Quiet Ribbon",
  horseId: HORSE,
  horseName: "Harbor Light",
  ownerId: ME,
  following: false,
  suggested: true,
  ...extra,
});

const rows = [
  { id: "yours", title: "Your horses", workouts: [clip("44444444-4444-4444-8444-444444444441", "Your horse")] },
  { id: "los-alamitos", title: "Los Alamitos morning works", workouts: [clip("44444444-4444-4444-8444-444444444442", "Morning work")] },
  { id: "today", title: "Workouts of the day", workouts: [clip("44444444-4444-4444-8444-444444444443", "Today")] },
  { id: "sales", title: "Sales under tack", workouts: [clip("44444444-4444-4444-8444-444444444444", "Under tack")] },
  { id: "shows", title: "Shows", workouts: [clip("44444444-4444-4444-8444-444444444445", "Show")] },
];

const horse = {
  id: HORSE,
  ownerId: ME,
  name: "Harbor Light",
  breed: "Quarter Horse",
  sex: "filly",
  color: "Bay",
  foaledYear: 2024,
  sire: "North Ledger",
  dam: "Quiet Ribbon",
  status: "training",
  trainer: "A. Smith",
  location: "Los Alamitos",
  description: "",
  mine: true,
  role: "lead",
  visibility: "members",
  coverImageId: null,
  owned: false,
  registryDocumented: false,
  registrationNumber: "",
  ownershipStatus: "unverified",
  disclaimer: "Stayblz does not establish legal ownership.",
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  images: [],
  records: [],
  owner: { id: ME, name: "Jason", headline: "Owner", isFollowing: false, me: true },
};

test("workout rows, the player, and the horse tab are phone first", async ({ page }) => {
  const posts: string[] = [];
  const confirms: boolean[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { workoutVideos: true, breedConfirmation: false, registryDocumentCenter: false, registryFilings: false } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null, live: [] } });
    if (path === "/api/tv/replays") return route.fulfill({ json: { replays: [] } });
    if (path === "/api/tv/youtube") return route.fulfill({ json: { channels: [], videos: [] } });
    if (path === "/api/tv/rows") return route.fulfill({ json: { rows } });
    if (path === "/api/tv/workouts" && request.method() === "GET") return route.fulfill({ json: { workouts: [clip("44444444-4444-4444-8444-444444444442", "Morning work")] } });
    if (path.endsWith("/confirm") && request.method() === "POST") {
      confirms.push((request.postDataJSON() as { accept?: boolean }).accept === true);
      return route.fulfill({ json: { workout: clip("44444444-4444-4444-8444-444444444441", "Your horse", { suggested: false }) } });
    }
    if (path.endsWith("/follow") && request.method() === "POST") return route.fulfill({ json: { isFollowing: true, followers: 1 } });
    if (path === "/api/community/posts" && request.method() === "POST") {
      posts.push((request.postDataJSON() as { body?: string }).body ?? "");
      return route.fulfill({ json: { post: { id: "55555555-5555-4555-8555-555555555555", body: posts[0], shareable: true } } });
    }
    if (path === `/api/community/horses/${HORSE}`) return route.fulfill({ json: { horse } });
    if (path === `/api/community/horses/${HORSE}/posts`) return route.fulfill({ json: { posts: [], next: null } });
    if (path === `/api/horses/${HORSE}/workouts`) return route.fulfill({ json: { workouts: [clip("44444444-4444-4444-8444-444444444441", "Your horse")] } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tv");
  await expect(page.getByRole("heading", { name: "Your horses" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Los Alamitos morning works" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Workouts of the day" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sales under tack" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shows", exact: true })).toBeVisible();
  expect(await overflow()).toBeLessThanOrEqual(1);
  const poster = page.getByRole("button", { name: /Harbor Light/ }).first();
  expect((await poster.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(48);
  await page.screenshot({ path: "/opt/cursor/artifacts/wk-rows-390.png" });

  await page.getByRole("button", { name: "Track", exact: true }).click();
  await page.getByRole("group", { name: "Pick a track" }).getByRole("button", { name: "Los Alamitos" }).click();
  await expect(page.getByRole("heading", { name: "Matching workouts" })).toBeVisible();
  await page.getByRole("button", { name: "Los Alamitos", exact: true }).click();
  await page.getByRole("group", { name: "Pick a track" }).getByRole("button", { name: "All tracks" }).click();

  await poster.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("iframe")).toHaveAttribute("src", /youtube\.com\/embed\/abcdefghijk/);
  await expect(dialog.getByText(":21.4", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Gate 4", { exact: true })).toBeVisible();
  await expect(dialog.getByText("A. Smith")).toBeVisible();
  await expect(dialog.getByText("North Ledger x Quiet Ribbon")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Video: Los Alamitos Race Course" })).toHaveAttribute("href", "https://losalamitos.com/");
  await expect(dialog.locator(".wk-stage > *")).toHaveCount(1);
  await page.screenshot({ path: "/opt/cursor/artifacts/wk-player-390.png" });
  await dialog.getByRole("button", { name: "Yes, that's my horse" }).click();
  await expect(dialog.getByText("Saved as your horse.")).toBeVisible();
  expect(confirms).toEqual([true]);
  await dialog.getByRole("button", { name: "Follow" }).click();
  await expect(dialog.getByRole("button", { name: "Unfollow" })).toBeVisible();
  await dialog.getByRole("button", { name: "Share", exact: true }).click();
  await expect(dialog.getByText("Posted to the feed. The public page shows this poster and description.")).toBeVisible();
  expect(posts[0]).toContain("Harbor Light works a quarter");
  await dialog.getByRole("button", { name: "Close" }).click();

  for (const width of [768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 900 });
    expect(await overflow()).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `/opt/cursor/artifacts/wk-rows-${width}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: /Harbor Light/ }).first().click();
  await page.screenshot({ path: "/opt/cursor/artifacts/wk-player-1280.png" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/community/horses/${HORSE}`);
  await expect(page.getByRole("heading", { name: "Workouts" })).toBeVisible();
  await expect(page.getByText("Suggested match. Not verified.")).toBeVisible();
  await page.locator("#horse-workouts").screenshot({ path: "/opt/cursor/artifacts/wk-horse-390.png" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator("#horse-workouts").screenshot({ path: "/opt/cursor/artifacts/wk-horse-1280.png" });

  const meta = workoutPreviewMeta({
    title: "Gate 4 work",
    description: "Harbor Light works a quarter in 21.4.",
    posterUrl: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg",
    horseName: "Harbor Light",
  }, "https://stayblz-app.com/tv/workouts/44444444-4444-4444-8444-444444444441");
  expect(meta.image).toBe("https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg");
  expect(meta.description).toContain("Harbor Light works a quarter");
  expect(meta.title).toBe("Harbor Light");
});

test("workout videos stay hidden when the flag is off", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { workoutVideos: false } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/tv/replays") return route.fulfill({ json: { replays: [] } });
    if (path === "/api/tv/youtube") return route.fulfill({ json: { channels: [], videos: [] } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.goto("/tv");
  await expect(page.getByRole("heading", { name: "STAYBLZ TV", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Morning works and shows" })).toHaveCount(0);
});
