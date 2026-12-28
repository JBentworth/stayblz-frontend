import { expect, test, type Page } from "@playwright/test";
import { workoutPreviewMeta } from "../src/tv/workoutShare";

async function shoot(page: Page, path: string) {
  await page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      try { animation.finish(); } catch { /* A looping animation has no end. */ }
    }
  });
  await page.addStyleTag({ content: ".gx-header, .gx-sidebar, .tvg-tabs, .gx-tabbar, .gx-shell.has-tabbar::after { position: static !important; }" });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator(".gx-shell").screenshot({ path });
}

const ME = "11111111-1111-4111-8111-111111111111";
const HORSE = "22222222-2222-4222-8222-222222222222";
const POSTER = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#121a1e"/><path d="M320 92l72 26v58c0 52-32 90-72 108-40-18-72-56-72-108v-58z" fill="none" stroke="#8fd9c4" stroke-width="8"/><path d="M320 124l40 14v32c0 30-18 52-40 64-22-12-40-34-40-64v-32z" fill="#16352c" stroke="#5fe3a9" stroke-width="3"/></svg>')}`;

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

const NAMES: [string, string, string][] = [
  ["Harbor Light", "21.4", "4"],
  ["Quiet Ribbon", "22.1", "2"],
  ["North Ledger", "21.8", "6"],
  ["Golden Boi", "22.4", "1"],
  ["Jess Mas", "21.2", "5"],
];
const pack = (row: number, title: string) => NAMES.map(([name, time, gate], index) => clip(
  `44444444-4444-4444-8444-${String(row * 10 + index).padStart(12, "0")}`,
  title,
  { horseName: name, title: name, time, gate, suggested: index === 0 },
));
const rows = [
  { id: "your-horses", title: "Your horses", workouts: [] },
  { id: "yours", title: "Your horses", workouts: pack(1, "Your horse") },
  { id: "los-alamitos", title: "Los Alamitos morning works", workouts: pack(2, "Morning work") },
  { id: "workouts-of-the-day", title: "Workouts of the day", workouts: pack(3, "Today") },
  { id: "races", title: "Races", workouts: [clip("44444444-4444-4444-8444-000000000099", "Saturday race", { horseName: "Race Day", time: null, gate: null, trainer: null, date: "2026-12-01", category: "races" })] },
  { id: "sales", title: "Sales under tack", workouts: pack(4, "Under tack") },
  { id: "shows", title: "Shows", workouts: [...pack(5, "Show"), clip("44444444-4444-4444-8444-000000000088", "Blank", { horseName: "", horseId: null, suggested: false, title: "", horse_name: "" })] },
  { id: "handicapping", title: "Handicapping", workouts: [] },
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
    if (path === "/api/features") return route.fulfill({ json: { workoutVideos: true, tvAlerts: true, breedConfirmation: false, registryDocumentCenter: false, registryFilings: false } });
    if (path === "/api/tv/alerts/mine") return route.fulfill({ json: { enabled: true, alerts: [] } });
    if (path === "/api/tv/alerts" && request.method() === "POST") return route.fulfill({ json: { alert: { id: "alert-1", ...(request.postDataJSON() as object) } } });
    if (path === "/api/tv/alerts" && request.method() === "DELETE") return route.fulfill({ json: { ok: true } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null, live: [] } });
    if (path === "/api/tv/replays") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/tv/youtube") {
      return route.fulfill({
        json: {
          channels: [{ id: "UCnyra0000000000000001", name: "NYRA", url: "https://www.youtube.com/@nyra", breed: "Thoroughbred" }],
          videos: [{
            id: "abcdefghijk",
            channelId: "UCnyra0000000000000001",
            title: "Saturday card",
            kind: "card",
            heading: "Saturday card",
            publishedAt: "2026-12-12T18:00:00Z",
            raceDay: "2026-12-12",
            races: 8,
            firstPost: null,
            highlight: null,
            description: "The card from NYRA.",
            views: 12,
          }],
        },
      });
    }
    if (path === "/api/tv/rows") return route.fulfill({ json: { rows } });
    if (path === "/api/tv/horses") {
      return route.fulfill({
        json: {
          horses: [
            { id: HORSE, horse_name: "Harbor Light", clip_count: 4, latest_date: "2026-12-12", poster_url: POSTER },
            { id: "66666666-6666-4666-8666-666666666666", name: "Quiet Ribbon", clipCount: 2, latest: "2026-12-11", posterUrl: POSTER },
          ],
        },
      });
    }
    if (path === "/api/tv/workouts" && request.method() === "GET") {
      const url = new URL(request.url());
      if (url.searchParams.get("horseId") === HORSE) return route.fulfill({ json: { workouts: [clip("44444444-4444-4444-8444-444444444442", "Morning work", { horse_name: "Harbor Light", horse_id: HORSE })] } });
      if (url.searchParams.get("breed") === "Thoroughbred") return route.fulfill({ json: { workouts: [] } });
      return route.fulfill({ json: { workouts: [clip("44444444-4444-4444-8444-444444444442", "Morning work")] } });
    }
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
    if (path === `/api/horses/${HORSE}/workouts`) return route.fulfill({ json: { workouts: pack(1, "Your horse") } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tv");
  await expect(page.getByRole("heading", { name: "No live broadcast right now" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Workouts & clips" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Alert me when anything goes live" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "See replays" })).toBeVisible();
  await shoot(page, "/opt/cursor/artifacts/tv-hero-off-390.png");
  await page.getByRole("button", { name: "Alert me when anything goes live" }).click();
  await expect(page.getByRole("button", { name: "Alerts on" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("We'll alert you")).toBeVisible();
  await page.waitForFunction(() => !document.body.innerText.includes("We'll alert you"));
  await shoot(page, "/opt/cursor/artifacts/tv-alert-390.png");
  await page.getByRole("tab", { name: "Workouts" }).click();
  await expect(page.getByRole("heading", { name: "Workouts & clips" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your horses" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your horses" })).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Los Alamitos morning works" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Workouts of the day" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "More to watch" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Races", exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "Sales" }).click();
  await expect(page.getByRole("heading", { name: "Sales under tack" })).toBeVisible();
  await page.getByRole("tab", { name: "Shows" }).click();
  await expect(page.getByRole("heading", { name: "Shows", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Handicapping" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Live" }).click();
  await expect(page.getByRole("heading", { name: "Replays" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Top tracks" })).toBeVisible();
  await expect(page.locator("#tvg-none-title")).toBeVisible();
  await page.getByRole("tab", { name: "Replays" }).click();
  await expect(page.getByRole("heading", { name: "Replays" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Saturday card" })).toBeVisible();
  await shoot(page, "/opt/cursor/artifacts/wk-replays-390.png");
  expect(await page.evaluate(() => performance.getEntriesByType("resource").some((entry) => entry.name.includes("/api/tv/replays")))).toBe(false);
  expect(await overflow()).toBeLessThanOrEqual(1);
  await page.getByRole("tab", { name: "Workouts" }).click();
  const poster = page.getByRole("button", { name: /Harbor Light/ }).first();
  expect((await poster.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(48);
  await expect(page.getByRole("link", { name: "Harbor Light" }).first()).toBeVisible();
  await page.getByRole("tab", { name: "Shows" }).click();
  await expect(page.getByText("Los Alamitos Race Course under tack").first()).toBeVisible();
  await expect(page.getByText("Unnamed work")).toHaveCount(0);
  await page.getByRole("tab", { name: "Workouts" }).click();
  await expect(page.getByRole("heading", { name: "Workouts & clips" })).toBeVisible();
  await page.locator("#wk-title").scrollIntoViewIfNeeded();
  await shoot(page, "/opt/cursor/artifacts/wk-rows-390.png");
  await page.locator(".wk-horses").screenshot({ path: "/opt/cursor/artifacts/wk-horses-390.png" });

  await expect(page.getByRole("button", { name: "QH", exact: true })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "TB", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "TB", exact: true }).click();
  await expect(page.getByRole("button", { name: "TB", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Nothing matches those filters" })).toBeVisible();
  await shoot(page, "/opt/cursor/artifacts/wk-empty-390.png");
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(page.getByRole("button", { name: "TB", exact: true })).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("tab", { name: "Workouts" }).click();
  await page.getByRole("button", { name: /Harbor Light/ }).filter({ hasText: "clips" }).click();
  await expect(page.getByRole("heading", { name: "Matching clips" })).toBeVisible();
  await page.getByRole("button", { name: /Harbor Light/ }).filter({ hasText: "clips" }).click();
  await expect(page.getByRole("heading", { name: "More to watch" })).toBeVisible();
  await page.getByRole("button", { name: "Track", exact: true }).click();
  await page.getByRole("group", { name: "Pick a track" }).getByRole("button", { name: "Los Alamitos" }).click();
  await expect(page.getByRole("heading", { name: "Matching clips" })).toBeVisible();
  await page.getByRole("button", { name: "Los Alamitos", exact: true }).click();
  await page.getByRole("group", { name: "Pick a track" }).getByRole("button", { name: "All tracks" }).click();

  await poster.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Play workout" })).toBeVisible();
  await expect(dialog.getByText("Sire x dam")).toBeVisible();
  await expect(dialog.getByText(":21.4", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Gate", { exact: true })).toBeVisible();
  await expect(dialog.getByText("4", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Trainer", { exact: true })).toBeVisible();
  await expect(dialog.getByText("A. Smith")).toBeVisible();
  await expect(dialog.getByText("North Ledger x Quiet Ribbon")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Source: Los Alamitos Race Course" })).toHaveAttribute("href", "https://losalamitos.com/");
  await page.screenshot({ path: "/opt/cursor/artifacts/wk-player-390.png" });
  await dialog.getByRole("button", { name: "Play workout" }).click();
  await expect(dialog.locator("iframe")).toHaveAttribute("src", /youtube\.com\/embed\/abcdefghijk/);
  await dialog.getByRole("button", { name: "Yes, that's my horse" }).click();
  await expect(dialog.getByText("Saved as your horse.")).toBeVisible();
  expect(confirms).toEqual([true]);
  await dialog.getByRole("button", { name: "Follow" }).click();
  await expect(dialog.getByRole("button", { name: "Unfollow" })).toBeVisible();
  await dialog.getByRole("button", { name: "Share", exact: true }).click();
  await expect(dialog.getByText("Posted to the feed. The public page shows this poster and description.")).toBeVisible();
  expect(posts[0]).toContain("Harbor Light works a quarter");
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: /Race Day/ }).click();
  const saleDialog = page.getByRole("dialog");
  await expect(saleDialog.getByText("Date", { exact: true })).toBeVisible();
  await expect(saleDialog.getByText("Races", { exact: true })).toBeVisible();
  await expect(saleDialog.getByText("Trainer", { exact: true })).toHaveCount(0);
  await expect(saleDialog.getByRole("button", { name: "Follow" })).toHaveCount(0);
  await page.screenshot({ path: "/opt/cursor/artifacts/wk-race-player-390.png" });
  await saleDialog.getByRole("button", { name: "Close" }).click();

  for (const width of [768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 900 });
    expect(await overflow()).toBeLessThanOrEqual(1);
    await page.locator("#wk-title").scrollIntoViewIfNeeded();
    await shoot(page, `/opt/cursor/artifacts/wk-rows-${width}.png`);
    if (width === 1280) await page.locator(".wk-horses").screenshot({ path: "/opt/cursor/artifacts/wk-horses-1280.png" });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("tab", { name: "Live" }).click();
  await page.getByRole("button", { name: "Alerts on" }).click();
  await page.locator(".tv-alert-toast").waitFor({ state: "hidden" });
  await expect(page.getByRole("button", { name: "Alert me when anything goes live" })).toBeVisible();
  await shoot(page, "/opt/cursor/artifacts/tv-hero-off-1280.png");
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 900 });
    await shoot(page, `/opt/cursor/artifacts/tv-hero-off-${width}.png`);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: "Alert me when anything goes live" }).click();
  await page.locator(".tv-alert-toast").waitFor({ state: "hidden" });
  await shoot(page, "/opt/cursor/artifacts/tv-alert-1280.png");
  await page.getByRole("tab", { name: "Workouts" }).click();
  await page.getByRole("button", { name: /Harbor Light/ }).first().click();
  await page.screenshot({ path: "/opt/cursor/artifacts/wk-player-1280.png" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(`**/api/community/horses/${HORSE}`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.fulfill({ json: { horse } });
  });
  await page.goto(`/community/horses/${HORSE}`);
  const skeleton = page.getByRole("status", { name: "Loading this horse" });
  await expect(skeleton).toBeVisible();
  await skeleton.screenshot({ path: "/opt/cursor/artifacts/horse-skel-390.png" });
  await expect(page.getByRole("heading", { name: "Workouts" })).toBeVisible();
  await expect(page.getByText("Suggested", { exact: true }).first()).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "Workouts & clips" })).toHaveCount(0);
});

test("live hero, starting soon, and a thin shelf", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { workoutVideos: true, tvAlerts: true } });
    if (path === "/api/tv/alerts/mine") return route.fulfill({ json: { enabled: true, alerts: [] } });
    if (path === "/api/tv/alerts" && request.method() === "POST") return route.fulfill({ json: { alert: { id: "alert-live", ...(request.postDataJSON() as object) } } });
    if (path === "/api/tv/alerts" && request.method() === "DELETE") return route.fulfill({ json: { ok: true } });
    if (path === "/api/tv/status") return route.fulfill({ json: {
      state: "live",
      title: "Los Alamitos Race 4",
      startsAt: null,
      featured: false,
      live: [{ channelId: "UCnyra0000000000000001", channelName: "Los Alamitos", track: "Los Alamitos", videoId: "LIVEvideo01", title: "Los Alamitos Race 4", startedAt: "2026-12-13T18:00:00Z", viewers: 120 }],
      upcoming: { channelId: "UCsoon0000000000000001", channelName: "Del Mar", title: "Saturday at Del Mar", startsAt: "2099-01-03T18:30:00Z" },
    } });
    if (path === "/api/tv/playback") return route.fulfill({ json: { url: "https://www.youtube-nocookie.com/embed/LIVEvideo01?autoplay=1", title: "Live", kind: "embed", embeddable: true, watchUrl: "https://www.youtube.com/watch?v=LIVEvideo01" } });
    if (path === "/api/tv/youtube") return route.fulfill({ json: { channels: [{ id: "UCnyra0000000000000001", name: "NYRA", url: "https://www.youtube.com/@nyra", breed: "Thoroughbred" }], videos: [{ id: "abcdefghijk", channelId: "UCnyra0000000000000001", title: "Saturday card", kind: "card", heading: "Saturday card", publishedAt: "2026-12-12T18:00:00Z", raceDay: "2026-12-12", races: 8, firstPost: null, highlight: null, description: "The card from NYRA.", views: 12 }] } });
    if (path === "/api/tv/replays") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/tv/rows") return route.fulfill({ json: { rows: [{ id: "workouts", title: "Recent workouts", workouts: pack(1, "Thin").slice(0, 2) }] } });
    if (path === "/api/tv/horses") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<html></html>" }));
  async function widths(name: string) {
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: width <= 390 ? 844 : width === 768 ? 1024 : 900 });
      await page.waitForFunction((value) => window.innerWidth === value, width);
      await page.waitForFunction(() => !document.body.innerText.includes("We'll alert you"));
      await shoot(page, `/opt/cursor/artifacts/${name}-${width}.png`);
    }
  }
  await page.goto("/tv");
  await expect(page.getByRole("tab", { name: "Live" })).toHaveAttribute("aria-selected", "true");
  // The fixture's next show is in 2099, so the Up next card is "Upcoming", not "Starting soon" (SB-087).
  await expect(page.locator("#tvg-soon-title")).toHaveText("Upcoming");
  await widths("tv-hero-live");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Alert me", exact: true }).first().click();
  await expect(page.getByText("We'll alert you")).toBeVisible();
  await page.waitForFunction(() => !document.body.innerText.includes("We'll alert you"));
  await shoot(page, "/opt/cursor/artifacts/tv-alert-live-390.png");
  await page.getByRole("tab", { name: "Workouts" }).click();
  await expect(page.getByRole("heading", { name: "More to watch" })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await widths("tv-thin");
  await page.getByRole("tab", { name: "Sales" }).click();
  await expect(page.getByRole("heading", { name: "No sale clips yet" })).toBeVisible();
  await expect(page.getByRole("button", { name: "TB", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "See the marketplace" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await widths("tv-sales");
  await page.getByRole("tab", { name: "Shows" }).click();
  await widths("tv-shows");
  await page.getByRole("tab", { name: "Replays" }).click();
  await widths("tv-replays");
});
