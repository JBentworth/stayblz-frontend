import { test, expect, type Page } from "@playwright/test";

// Every API is mocked: these tests prove the page flow, not the real backend, a real stream or a phone.
type Status = { state: "live" | "upcoming" | "off_air"; title: string | null; startsAt: string | null; [extra: string]: unknown };
type Reply = { status: number; json: unknown };
const OFF: Status = { state: "off_air", title: null, startsAt: null };

async function mockTv(
  page: Page,
  {
    status = OFF as Status | number,
    playback = { status: 409, json: { code: "off_air", error: "Nothing is on air right now." } } as Reply | ((url: URL) => Reply),
    youtube = { status: 200, json: { channels: [], videos: [] } } as Reply,
    replays = { status: 404, json: { error: "Not found" } } as Reply,
  } = {},
) {
  const calls = { status: 0, playback: 0, playbackUrls: [] as string[] };
  const state = { status };
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me")
      return route.fulfill({ json: { user: { id: "member", username: "member", displayName: "Racing Member", role: "member" } } });
    if (path === "/api/tv/status") {
      calls.status++;
      return typeof state.status === "number"
        ? route.fulfill({ status: state.status, json: { error: "STAYBLZ TV is unavailable right now." } })
        : route.fulfill({ json: state.status });
    }
    if (path === "/api/tv/playback") {
      calls.playback++;
      calls.playbackUrls.push(url.pathname + url.search);
      return route.fulfill(typeof playback === "function" ? playback(url) : playback);
    }
    if (path === "/api/tv/youtube") return route.fulfill(youtube);
    if (path === "/api/tv/replays") return route.fulfill(replays);
    if (path === "/api/tv/rows") return route.fulfill({ json: { rows: [] } });
    if (path === "/api/features") return route.fulfill({ json: { workoutVideos: true } });
    return route.fulfill({ status: 403, json: { error: "Private workspace" } });
  });
  return { calls, state };
}

// YouTube is never reached: its player and thumbnails are stood in for.
async function stubYouTube(page: Page) {
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<html></html>" }));
  await page.route("https://i.ytimg.com/**", (route) => route.fulfill({ status: 404, body: "" }));
}

const CH = "UCzU39Vjjyv2_SXipboFPAsQ";
const CH2 = "UCkhBqbxs8CbO-vYxKROF73g";
const CH3 = "UC7NsS9H61hQ51JLeaHHeivA";
const YT = {
  status: 200,
  json: {
    channels: [
      { id: CH, name: "Los Alamitos Race Course", url: `https://www.youtube.com/channel/${CH}`, track: "Los Alamitos Race Course", breed: "Quarter Horse", streamsCards: true },
      { id: CH2, name: "Red Shores", url: `https://www.youtube.com/channel/${CH2}`, track: "Red Shores (Charlottetown)", breed: "Harness", streamsCards: true },
      { id: CH3, name: "Del Mar", url: `https://www.youtube.com/channel/${CH3}`, track: "Del Mar", breed: "Thoroughbred", streamsCards: true },
    ],
    videos: [
      {
        id: "cJA4RJ5teuw",
        channelId: CH,
        title: "Los Alamitos NIGHTTIME Full Card & Replays on - Sunday, November 15",
        kind: "card",
        heading: "Sunday night card",
        publishedAt: "2026-11-16T06:01:05.000Z",
        raceDay: "2026-11-15",
        races: 8,
        firstPost: "5:10 PM",
        highlight: "Paul Jones sets an all-time Quarter Horse win record!",
        description: "8 Races starting at 5:10 PM. Paul Jones sets an all-time Quarter Horse win record!",
        views: 1234,
        durationSec: 14520,
        wasLive: true,
      },
      {
        id: "RSrace00014",
        channelId: CH2,
        title: "CDP 2026 November 21 R14",
        kind: "race",
        heading: "CDP 2026 November 21 R14",
        publishedAt: "2026-11-15T22:06:55.000Z",
        raceDay: "2026-11-21",
        races: null,
        firstPost: null,
        highlight: null,
        description: "",
        views: 88,
        durationSec: 130,
        wasLive: false,
      },
      {
        id: "cHSBFpM-Oeg",
        channelId: CH,
        title: "Los Alamitos Preview Show for November 14-15",
        kind: "preview",
        heading: "Preview show",
        publishedAt: "2026-11-14T01:40:12.000Z",
        raceDay: null,
        races: null,
        firstPost: null,
        highlight: null,
        description: "The running of the G2 Las Damas headlines the weekend.",
        views: null,
      },
    ],
  },
};
const LIVE_EMBED = {
  status: 200,
  json: { url: "https://www.youtube-nocookie.com/embed/83L5qoWNHYM?autoplay=1", title: "Los Alamitos", kind: "embed" },
};

const noOverflow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test("off air: honest message and no player request", async ({ page }) => {
  const { calls } = await mockTv(page);
  await page.goto("/tv");
  await expect(page.locator(".tvg-onscreen")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No live broadcast right now" })).toBeVisible();
  await expect(page.locator("video")).toHaveCount(0);
  expect(calls.playback).toBe(0);
});

test("upcoming: shows the title and start time", async ({ page }) => {
  await mockTv(page, { status: { state: "upcoming", title: "Saturday card", startsAt: "2099-01-03T18:30:00Z" } });
  await page.goto("/tv");
  await expect(page.locator(".tvg-onscreen")).toHaveText("Coming up");
  await expect(page.getByRole("heading", { name: "Saturday card" }).first()).toBeVisible();
  await expect(page.locator('time[datetime="2099-01-03T18:30:00Z"]').first()).toBeVisible();
});

test("status failure shows a retry that recovers", async ({ page }) => {
  const { state } = await mockTv(page, { status: 503 });
  await page.goto("/tv");
  await expect(page.getByRole("alert")).toContainText("unavailable");
  state.status = OFF;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".tvg-onscreen")).toBeVisible();
});

test("live: the player asks for playback; a failure offers Try again", async ({ page }) => {
  const { calls } = await mockTv(page, {
    status: { state: "live", title: "Keeneland – Race 7", startsAt: null },
    playback: { status: 503, json: { error: "The broadcast is unavailable right now." } },
  });
  await page.goto("/tv");
  await expect(page.locator(".tvg-onscreen")).toHaveText("Live");
  await expect(page.locator(".tvg-bar-title")).toHaveText("Keeneland – Race 7");
  await expect(page.locator(".tvg-live-poster")).not.toContainText("Keeneland");
  await expect(page.locator("video")).toHaveCount(1);
  await expect(page.getByRole("alert")).toContainText("unavailable");
  const before = calls.playback;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect.poll(() => calls.playback).toBeGreaterThan(before);
});

test("live demo embed: YouTube's player fills the screen, no HLS video or our sound button", async ({ page }) => {
  const url = "https://www.youtube-nocookie.com/embed/cJA4RJ5teuw?autoplay=1&playsinline=1&rel=0";
  await mockTv(page, {
    status: { state: "live", title: "Los Alamitos Race Course", startsAt: null },
    playback: { status: 200, json: { url, title: "Los Alamitos Race Course", kind: "embed" } },
  });
  // The test never reaches YouTube; an empty page stands in for its player.
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<html></html>" }));
  await page.goto("/tv");
  const frame = page.locator("iframe.tv-embed");
  // The server's address plus YouTube's command switch for the volume control.
  const src = new URL((await frame.getAttribute("src"))!);
  expect(`${src.origin}${src.pathname}`).toBe("https://www.youtube-nocookie.com/embed/cJA4RJ5teuw");
  expect(src.searchParams.get("enablejsapi")).toBe("1");
  expect(src.searchParams.get("origin")).toBe(new URL(page.url()).origin);
  expect(src.searchParams.get("autoplay")).toBe("1");
  await expect(frame).toHaveAttribute("referrerpolicy", "strict-origin-when-cross-origin");
  await expect(frame).toHaveAttribute("title", "Live race telecast: Los Alamitos Race Course");
  await expect(page.locator("video")).toBeHidden();
  await expect(page.getByText("Connecting to the broadcast…")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Tap for sound" })).toHaveCount(0);
  const screen = (await page.locator(".tvg-player").boundingBox())!;
  const box = (await frame.boundingBox())!;
  expect(box.width).toBeGreaterThan(300);
  expect(Math.abs(box.width - screen.width)).toBeLessThan(2);
  expect(Math.abs(box.height - screen.height)).toBeLessThan(2);
});

test("live but ended before playback: the page re-checks and shows off air", async ({ page }) => {
  const { state } = await mockTv(page, { status: { state: "live", title: null, startsAt: null } });
  await page.route("**/api/tv/playback", async (route) => {
    state.status = OFF;
    await route.fulfill({ status: 409, json: { code: "off_air", error: "Nothing is on air right now." } });
  });
  await page.goto("/tv");
  await expect(page.getByRole("heading", { name: "No live broadcast right now" })).toBeVisible();
  await expect(page.locator("video")).toHaveCount(0);
});

for (const width of [320, 375, 390]) {
  test(`phone ${width}px: no overflow, player fills the width (inside the page margins) at 16:9`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await mockTv(page, {
      status: { state: "live", title: "A very long broadcast title that has to wrap on a small phone screen", startsAt: null },
      playback: { status: 503, json: { error: "The broadcast is unavailable right now." } },
    });
    await page.goto("/tv");
    await expect(page.getByRole("alert")).toBeVisible();
    await noOverflow(page);
    const box = (await page.locator(".tvg-screen").boundingBox())!;
    // The glass redesign keeps a small page margin on phones (no longer edge to edge).
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.width).toBeGreaterThanOrEqual(width - 28);
    expect(Math.abs(box.x - (width - (box.x + box.width)))).toBeLessThanOrEqual(2);
    // The video area under the Live strip stays 16:9.
    const video = (await page.locator(".tvg-player").boundingBox())!;
    expect(Math.abs(video.height - (video.width * 9) / 16)).toBeLessThan(2);
    const retry = (await page.getByRole("button", { name: "Try again" }).boundingBox())!;
    expect(retry.height).toBeGreaterThanOrEqual(40);
  });
}

test("phone: off-air screen and Updates link fit at 320px in dark mode", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await mockTv(page);
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "dark"));
  await page.goto("/tv");
  await expect(page.getByRole("heading", { name: "No live broadcast right now" })).toBeVisible();
  await noOverflow(page);
  const link = (await page.getByRole("link", { name: "See Updates" }).boundingBox())!;
  expect(link.height).toBeGreaterThanOrEqual(44);
});

test("landscape phone: the live screen fits the height", async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await mockTv(page, {
    status: { state: "live", title: null, startsAt: null },
    playback: { status: 503, json: { error: "The broadcast is unavailable right now." } },
  });
  await page.goto("/tv");
  await expect(page.getByRole("alert")).toBeVisible();
  await noOverflow(page);
  const box = (await page.locator(".tvg-screen").boundingBox())!;
  expect(box.height).toBeLessThanOrEqual(360);
});

/* ---------- YouTube replays (demo) ---------- */

test("replays open on the track channels; the Channel menu groups them by breed; no sample data", async ({ page }) => {
  await mockTv(page, { youtube: YT, status: { ...OFF, live: [{ channelId: CH2, channelName: "Red Shores", track: null, title: "Live", startedAt: null, viewers: 3 }], featured: false } });
  await stubYouTube(page);
  await page.goto("/tv");
  await expect(page.getByText("Sample data")).toHaveCount(0);
  // No race replays with results yet (404): no surface buttons, no Track menu, no made-up races.
  await expect(page.getByRole("group", { name: "Surface" })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: /^Track/ })).toHaveCount(0);
  const channel = page.getByRole("button", { name: /^Channel/ });
  await expect(channel).toContainText("All channels");
  await channel.click();
  const menu = page.getByRole("group", { name: "Channel" });
  await expect(menu.getByText("Thoroughbred")).toBeVisible();
  await expect(menu.getByText("Quarter Horse")).toBeVisible();
  await expect(menu.getByText("Harness")).toBeVisible();
  await expect(menu.getByRole("button", { name: "Red Shores · Live" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Race cards", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".tvg-count")).toContainText("1 race card from all channels");
  await page.getByRole("button", { name: "Everything", exact: true }).click();
  await expect(page.locator(".tvg-count")).toContainText("3 videos from all channels");
  if (await page.getByRole("button", { name: /^Channel/ }).getAttribute("aria-expanded") === "true") {
    await page.getByRole("button", { name: /^Channel/ }).click();
  }
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const pills = page.getByRole("group", { name: "Show" });
    const tops = await pills.locator("button").evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().top));
    if (width === 390) {
      for (const button of await pills.locator("button").all()) {
        await expect(button).toBeVisible();
        const box = (await button.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5);
        expect(await button.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), await button.innerText()).toBeTruthy();
      }
      await expect(pills.getByRole("button", { name: "Single races", exact: true })).toHaveText("Single races");
    }
    const replayCard = page.getByRole("region", { name: "Replays" }).locator(".tvg-card").first();
    const badge = replayCard.locator(".tvg-thumb-top .tvg-chip-channel");
    const play = replayCard.locator(".tile-play");
    await expect(badge).toContainText("Los Alamitos Race Course");
    expect(await badge.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), `channel badge fits at ${width}px`).toBeTruthy();
    const badgeBox = (await badge.boundingBox())!;
    const playBox = (await play.boundingBox())!;
    const badgeClear =
      badgeBox.x + badgeBox.width <= playBox.x - 2 ||
      badgeBox.y + badgeBox.height <= playBox.y + 1 ||
      playBox.y + playBox.height <= badgeBox.y + 1;
    expect(badgeClear, `channel badge stays clear of play at ${width}px`).toBeTruthy();
    const previewMeta = page.locator(".tvg-card").filter({ hasText: "Preview show" }).locator(".tvg-meta");
    await expect(previewMeta).toContainText("YouTube");
    expect(await previewMeta.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), `Preview YouTube stays fully visible at ${width}px`).toBeTruthy();
    await page.screenshot({ path: `/opt/cursor/artifacts/tv-replay-filters-${width}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  if (await page.getByRole("button", { name: /^Channel/ }).getAttribute("aria-expanded") !== "true") {
    await page.getByRole("button", { name: /^Channel/ }).click();
  }
  await page.getByRole("group", { name: "Channel" }).getByRole("button", { name: "Los Alamitos Race Course" }).click();
  await expect(page).toHaveURL(new RegExp(`yt=${CH}`));
  await expect(page.locator(".tvg-count")).toContainText("2 videos from Los Alamitos Race Course");
  const card = page.getByRole("region", { name: "Replays" }).locator(".tvg-card").first();
  await expect(card.getByRole("heading", { name: "Sunday night card" })).toBeVisible();
  await expect(card.locator(".tvg-race-no")).toHaveText("8 races");
  await expect(card).toContainText("Paul Jones sets an all-time Quarter Horse win record!");
  await expect(card.locator(".tvg-podium")).toContainText("First post5:10 PM");
  await expect(card.locator(".tvg-duration")).toHaveText("4:02:00");
  await expect(card.locator(".tile-still")).toHaveAttribute("data-poster", "https://i.ytimg.com/vi/cJA4RJ5teuw/hqdefault.jpg");

  await page.getByRole("button", { name: "Race cards", exact: true }).click();
  await expect(page).toHaveURL(/type=card/);
  await expect(page.locator(".tvg-count")).toContainText("1 race card from Los Alamitos Race Course");
  await page.getByRole("button", { name: /^Channel/ }).click();
  await page.getByRole("group", { name: "Channel" }).getByRole("button", { name: "All channels" }).click();
  await expect(page).not.toHaveURL(/type=/);
  await expect(page.locator(".tvg-count")).toContainText("1 race card from all channels");
  await page.getByRole("button", { name: "Single races", exact: true }).click();
  await expect(page).toHaveURL(/type=race/);
  await expect(page.getByRole("region", { name: "Replays" }).locator(".tvg-card")).toHaveCount(1);
  await expect(page.getByRole("region", { name: "Replays" }).locator(".tvg-card .tvg-thumb-top")).toContainText("Race replay");
});

test("replays come from the YouTube feed, not /api/tv/replays", async ({ page }) => {
  const hits: string[] = [];
  await mockTv(page, { youtube: YT });
  await page.route("**/api/tv/replays", (route) => {
    hits.push(route.request().url());
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await stubYouTube(page);
  await page.goto("/tv");
  await page.getByRole("tab", { name: "Replays" }).click();
  const channel = page.getByRole("button", { name: /^Channel/ });
  await expect(channel).toContainText("All channels");
  await expect(page.getByRole("heading", { name: "Sunday night card" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Surface" })).toHaveCount(0);
  expect(hits).toEqual([]);
});

test("YouTube: a replay takes over the screen as Replay; Back to live returns to the live feed", async ({ page }) => {
  const { calls } = await mockTv(page, { status: { state: "live", title: "Los Alamitos", startsAt: null }, playback: LIVE_EMBED, youtube: YT });
  await stubYouTube(page);
  await page.goto(`/tv?yt=all`);
  await expect(page.locator(".tvg-onscreen")).toHaveText("Live");
  const before = calls.playback;
  await page.getByRole("button", { name: /Watch replay: Sunday night card/ }).click();
  await expect(page).toHaveURL(/watch=cJA4RJ5teuw/);
  const screen = page.locator(".tvg-screen");
  await expect(screen.locator(".tvg-onscreen")).toHaveText("Replay");
  await expect(screen.locator("iframe")).toHaveCount(1);
  await expect(screen.locator("iframe")).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\/cJA4RJ5teuw\?/);
  await expect(screen.locator("iframe")).toHaveAttribute("referrerpolicy", "strict-origin-when-cross-origin");
  const side = page.getByRole("complementary", { name: "Now playing" });
  await expect(side.getByRole("heading", { name: "Sunday night card" })).toBeVisible();
  await expect(side.locator(".tvg-facts")).toContainText("First post5:10 PM");
  await expect(side.getByRole("link", { name: "Open on YouTube" })).toHaveAttribute("href", "https://www.youtube.com/watch?v=cJA4RJ5teuw");
  await expect(page.locator(".tvg-card.is-playing")).toHaveCount(1);

  await screen.getByRole("button", { name: "Back to live" }).click();
  await expect(page).not.toHaveURL(/watch=/);
  await expect(screen.locator(".tvg-onscreen")).toHaveText("Live");
  await expect(screen.locator("iframe")).toHaveAttribute("src", /83L5qoWNHYM/);
  expect(calls.playback).toBeGreaterThan(before);

  // The browser's Back button goes to the replay again.
  await page.goBack();
  await expect(screen.locator(".tvg-onscreen")).toHaveText("Replay");
});

test("YouTube: while off air the button closes the replay instead", async ({ page }) => {
  await mockTv(page, { youtube: YT });
  await stubYouTube(page);
  await page.goto("/tv?yt=all&watch=cHSBFpM-Oeg");
  await expect(page.locator(".tvg-onscreen")).toHaveText("Replay");
  await expect(page.getByRole("complementary", { name: "Now playing" })).toContainText("The running of the G2 Las Damas");
  await page.locator(".tvg-screen").getByRole("button", { name: "Close replay" }).click();
  await expect(page.getByRole("heading", { name: "No live broadcast right now" })).toBeVisible();
});

test("YouTube: a failed load says so with Try again", async ({ page }) => {
  await mockTv(page, { youtube: { status: 502, json: { error: "YouTube replays couldn't be loaded right now." } } });
  await page.goto("/tv?yt=all");
  await expect(page.getByRole("alert")).toContainText("YouTube replays could not be loaded.");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

for (const width of [320, 375]) {
  test(`YouTube phone ${width}px: replay screen at 16:9, no overflow, 44px back button`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await mockTv(page, { status: { state: "live", title: "Los Alamitos", startsAt: null }, playback: LIVE_EMBED, youtube: YT });
    await stubYouTube(page);
    await page.goto("/tv?yt=all&watch=cJA4RJ5teuw");
    await expect(page.locator(".tvg-onscreen")).toHaveText("Replay");
    await noOverflow(page);
    const box = (await page.locator(".tvg-screen").boundingBox())!;
    const video = (await page.locator(".tvg-player").boundingBox())!;
    expect(Math.abs(video.height - (video.width * 9) / 16)).toBeLessThan(2);
    const back = (await page.locator(".tvg-back-live").boundingBox())!;
    expect(back.height).toBeGreaterThanOrEqual(44);
    expect(back.x + back.width).toBeLessThanOrEqual(width);
  });
}

test("YouTube's player corners stay clear: the badge and Back to live sit above the video, not on it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await mockTv(page, { status: { state: "live", title: "Los Alamitos", startsAt: null }, playback: LIVE_EMBED, youtube: YT });
  await stubYouTube(page);
  for (const path of ["/tv", "/tv?yt=all&watch=cJA4RJ5teuw"]) {
    await page.goto(path);
    const frame = page.locator(".tvg-screen iframe");
    await expect(frame).toHaveCount(1);
    const video = (await frame.boundingBox())!;
    for (const sel of [".tvg-onscreen", ".tvg-back-live"]) {
      const el = page.locator(`.tvg-screen ${sel}`);
      if (!(await el.count())) continue;
      const b = (await el.boundingBox())!;
      expect(b.y + b.height, `${sel} on ${path}`).toBeLessThanOrEqual(video.y + 0.5);
    }
    // Nothing of ours is on top of the player's corners (where its unmute and volume buttons are).
    for (const [x, y] of [[24, 24], [video.width - 24, 24], [24, video.height - 24], [video.width - 24, video.height - 24]]) {
      const hit = await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.tagName, [video.x + x, video.y + y]);
      expect(hit, `${path} @${x},${y}`).toBe("IFRAME");
    }
  }
});

/* ---------- Tracks live on YouTube ---------- */

const LIVE_TRACKS: Status = {
  state: "live",
  title: "Race 4",
  startsAt: null,
  featured: false,
  // The featured broadcast's pass is missing, but tracks' YouTube streams are free.
  access: { allowed: false, reason: "required", plan: "tv_monthly" },
  // As the server sends them: the latest stream to start first.
  live: [
    { channelId: CH, channelName: "Los Alamitos Race Course", track: "Los Alamitos", videoId: "LIVEvideo01", title: "Race 4", startedAt: "2026-11-23T01:00:00Z", viewers: 500 },
    { channelId: CH3, channelName: "Del Mar", track: "Del Mar", videoId: "DMlive00001", title: "Sunday, November 22 at Del Mar", startedAt: "2026-11-22T20:00:00Z", viewers: 900 },
  ],
  upcoming: null,
  latest: null,
};
const trackPlayback = (url: URL): Reply => {
  const id = url.searchParams.get("channel") === CH ? "LIVEvideo01" : "DMlive00001";
  return { status: 200, json: { url: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`, title: "Live", kind: "embed", embeddable: true, watchUrl: `https://www.youtube.com/watch?v=${id}` } };
};

test("live tracks: the latest to start plays first, free; Live now cards and the side panel switch tracks", async ({ page }) => {
  const { calls } = await mockTv(page, { status: LIVE_TRACKS, playback: trackPlayback, youtube: YT });
  await stubYouTube(page);
  await page.goto("/tv");
  await expect(page.locator(".tvg-onscreen")).toHaveText("Live");
  await expect(page.locator(".tvg-screen iframe")).toHaveAttribute("src", /LIVEvideo01/);
  await expect(page.getByText("Live races need the TV Pass")).toHaveCount(0);
  expect(calls.playbackUrls[0]).toBe(`/api/tv/playback?channel=${CH}`);
  const side = page.getByRole("complementary", { name: "On air" });
  await expect(side).toContainText("Live now (2)");
  await expect(side.locator(".tvg-side-time")).toContainText("Los Alamitos · 500 watching");
  await expect(page.locator(".tvg-bar-title")).toHaveText("Los Alamitos · Race 4");
  await expect(side.locator(".tvg-now")).toHaveCount(0);
  await expect(side).not.toContainText("Los Alamitos · Race 4");
  await expect(side.getByRole("link", { name: "See Updates" })).toHaveCount(0);
  await expect(side.locator(".tvg-side-foot")).toHaveCount(0);

  // The Live now section sits above Replays, one card per live track.
  const liveNow = page.getByRole("region", { name: "Live now" });
  await expect(liveNow).toContainText("2 tracks are racing live on YouTube");
  const box = (await liveNow.boundingBox())!;
  const replays = (await page.getByRole("region", { name: "Replays" }).boundingBox())!;
  expect(box.y).toBeLessThan(replays.y);
  await expect(liveNow.locator(".tvg-card")).toHaveCount(2);
  await expect(liveNow.locator(".tvg-card.is-playing")).toContainText("Los Alamitos · Race 4");
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    if (width >= 1280) {
      const section = await liveNow.boundingBox();
      const boxes = await liveNow.locator(".tvg-card").evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().width));
      expect(boxes.reduce((sum, width) => sum + width, 0)).toBeGreaterThan((section?.width ?? 0) * 0.8);
    }
    await page.screenshot({ path: `/opt/cursor/artifacts/tv-live-title-${width}.png` });
    const delMarRow = page.getByRole("list", { name: "Tracks live now" }).getByRole("button", { name: /Del Mar/ });
    await expect(delMarRow).toContainText("Sunday, November 22 at Del Mar");
    expect(await delMarRow.locator("small").first().evaluate((node) => node.scrollWidth <= node.clientWidth + 1), `Del Mar title stays fully visible at ${width}px`).toBeTruthy();
    const place = delMarRow.locator(".tvg-nowrap");
    await expect(place).toHaveText("Del Mar");
    expect(await place.evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()];
      return rects.length === 1 || rects.every((rect) => Math.abs(rect.top - rects[0].top) < 2);
    }), `Del Mar stays together at ${width}px`).toBeTruthy();
    const alamitos = page.getByRole("list", { name: "Tracks live now" }).getByRole("button", { name: /Los Alamitos/ });
    const titleLines = await alamitos.locator("strong").evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const lines = new Map<number, string>();
      for (const rect of range.getClientRects()) {
        const key = Math.round(rect.top);
        lines.set(key, `${lines.get(key) ?? ""}${node.textContent ?? ""}`);
      }
      return [...new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)))].length;
    });
    const alamitosText = await alamitos.locator("strong").innerText();
    expect(alamitosText.replace(/\s+/g, " ").trim(), `Los Alamitos title stays complete at ${width}px`).toBe("Los Alamitos Race Course");
    if (titleLines > 1) {
      expect(alamitosText.split("\n").every((line) => line.trim().split(/\s+/).length !== 1), `Los Alamitos title leaves no single word alone at ${width}px`).toBeTruthy();
    }
    if (width <= 768) {
      expect(alamitosText.split("\n").map((line) => line.trim()), `Los Alamitos wraps as two phrases at ${width}px`).toEqual(["Los Alamitos", "Race Course"]);
    }
    const viewers = (await alamitos.locator(".tvg-live-viewers").boundingBox())!;
    const titleBox = (await alamitos.locator("strong").boundingBox())!;
    expect(titleBox.x + titleBox.width, `Los Alamitos title stays clear of viewers at ${width}px`).toBeLessThanOrEqual(viewers.x + 1);
    await expect(page.getByRole("complementary", { name: "On air" }).getByRole("link", { name: "See Updates" })).toHaveCount(0);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(liveNow.locator(".tvg-brand-poster").first()).toContainText("Los Alamitos");
  await liveNow.getByRole("button", { name: "Watch live: Del Mar" }).click();
  await expect(page).toHaveURL(new RegExp(`live=${CH3}`));
  await expect(page.locator(".tvg-screen iframe")).toHaveAttribute("src", /DMlive00001/);
  await expect(page.locator(".tvg-bar-title")).toHaveText("Sunday, November 22 at Del Mar");
  await expect(liveNow.locator(".tvg-card.is-playing")).toContainText("Sunday, November 22 at Del Mar");

  const list = side.getByRole("list", { name: "Tracks live now" });
  await expect(list.getByRole("button", { pressed: true })).toContainText("Del Mar");
  await list.getByRole("button", { name: /Los Alamitos/ }).click();
  await expect(page).toHaveURL(new RegExp(`live=${CH}`));
  await expect(page.locator(".tvg-screen iframe")).toHaveAttribute("src", /LIVEvideo01/);
});

test("no Live now section while nothing is live", async ({ page }) => {
  await mockTv(page, { youtube: YT });
  await page.goto("/tv");
  await expect(page.getByRole("heading", { name: "No live broadcast right now" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Live now" })).toHaveCount(0);
});

test("live track that only allows YouTube: a link to watch it there", async ({ page }) => {
  await mockTv(page, {
    status: { ...LIVE_TRACKS, live: [(LIVE_TRACKS.live as unknown[])[0]] },
    playback: { status: 200, json: { url: "https://www.youtube-nocookie.com/embed/DMlive00001", title: "Live", kind: "embed", embeddable: false, watchUrl: "https://www.youtube.com/watch?v=DMlive00001" } },
  });
  await page.goto("/tv");
  await expect(page.getByText("This track only allows its live stream to play on YouTube.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Watch on YouTube" })).toHaveAttribute("href", "https://www.youtube.com/watch?v=DMlive00001");
  await expect(page.locator(".tvg-screen iframe")).toHaveCount(0);
});

test("the featured broadcast plays for free even while tracks are live", async ({ page }) => {
  await mockTv(page, {
    status: { ...LIVE_TRACKS, featured: true, title: "STAYBLZ special" },
    playback: (url) =>
      url.searchParams.get("channel")
        ? trackPlayback(url)
        : { status: 200, json: { url: "https://www.youtube-nocookie.com/embed/FEATlive0001?autoplay=1", title: "STAYBLZ special", kind: "embed", embeddable: true } },
  });
  await stubYouTube(page);
  await page.goto("/tv");
  await expect(page.getByRole("region", { name: "STAYBLZ TV Pass" })).toHaveCount(0);
  await expect(page.locator(".tvg-screen iframe")).toHaveAttribute("src", /FEATlive0001/);
  await page.getByRole("button", { name: "Watch live: Del Mar" }).click();
  await expect(page.locator(".tvg-screen iframe")).toHaveAttribute("src", /DMlive00001/);
});

test("off air: the latest finished broadcast plays in the screen", async ({ page }) => {
  await mockTv(page, {
    youtube: YT,
    status: { ...OFF, featured: false, live: [], upcoming: null, latest: { channelId: CH, channelName: "Los Alamitos", videoId: "cJA4RJ5teuw", title: "Full card", endedAt: "2026-11-16T05:00:00Z" } },
  });
  await stubYouTube(page);
  await page.goto("/tv");
  await expect(page.locator(".tvg-screen.is-replay iframe")).toHaveAttribute("src", /cJA4RJ5teuw/);
  await expect(page.locator(".tvg-onscreen")).toContainText("Replay");
  await expect(page.locator(".tvg-bar-title")).toContainText("Los Alamitos");
  await expect(page.getByRole("heading", { name: "No live broadcast right now" })).toHaveCount(0);
});

test("upcoming track stream: countdown names the channel", async ({ page }) => {
  await mockTv(page, {
    status: { state: "upcoming", title: "Saturday at Del Mar", startsAt: "2099-01-03T18:30:00.000Z", featured: false, live: [], latest: null, upcoming: { channelId: CH3, channelName: "Del Mar", title: "Saturday at Del Mar", startsAt: "2099-01-03T18:30:00.000Z" } },
  });
  await page.goto("/tv");
  await expect(page.locator(".tvg-onscreen")).toHaveText("Coming up");
  await expect(page.locator(".tvg-side-time")).toContainText("Del Mar");
});

for (const width of [320, 375]) {
  test(`phone ${width}px: live track list and Channel menu fit`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await mockTv(page, { status: LIVE_TRACKS, playback: trackPlayback, youtube: YT });
    await stubYouTube(page);
    await page.goto("/tv");
    await expect(page.getByRole("list", { name: "Tracks live now" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Channel/ })).toBeVisible();
    await noOverflow(page);
    const pick = (await page.getByRole("list", { name: "Tracks live now" }).getByRole("button").first().boundingBox())!;
    expect(pick.height).toBeGreaterThanOrEqual(44);
  });
}

/* ---------- Volume ---------- */

// A stand-in for YouTube's player: answers the page's hello with its level and echoes volume commands.
const FAKE_PLAYER = `<html><body><script>
  let volume = 80, muted = false;
  const tell = (event) => parent.postMessage(JSON.stringify({ event, info: { volume, muted } }), "*");
  addEventListener("message", (e) => {
    const d = JSON.parse(e.data);
    if (d.event === "listening") tell("initialDelivery");
    if (d.event === "command") {
      if (d.func === "setVolume") volume = d.args[0];
      if (d.func === "mute") muted = true;
      if (d.func === "unMute") muted = false;
      tell("infoDelivery");
    }
  });
</script></body></html>`;

async function fakePlayer(page: Page) {
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: FAKE_PLAYER }));
  await page.route("https://i.ytimg.com/**", (route) => route.fulfill({ status: 404, body: "" }));
}

test("volume: slider and mute in the strip control YouTube's player and follow its level; the level is remembered", async ({ page }) => {
  await mockTv(page, { status: LIVE_TRACKS, playback: trackPlayback, youtube: YT });
  await fakePlayer(page);
  await page.goto("/tv");
  const bar = page.locator(".tvg-screen-bar");
  const slider = bar.getByRole("slider", { name: "Volume" });
  // The player's own level (80) shows once it answers.
  await expect(slider).toHaveValue("80");
  await slider.fill("25");
  await expect(slider).toHaveValue("25");
  await expect(slider).toHaveAttribute("aria-valuetext", "25%");
  await bar.getByRole("button", { name: "Mute" }).click();
  await expect(slider).toHaveValue("0");
  await expect(slider).toHaveAttribute("aria-valuetext", "Muted");
  await bar.getByRole("button", { name: "Unmute" }).click();
  await expect(slider).toHaveValue("25");
  expect(await page.evaluate(() => localStorage.getItem("stayblz.tv.volume"))).toBe('{"volume":25,"muted":false}');

  // The next stream gets the remembered level.
  await page.getByRole("button", { name: "Watch live: Del Mar" }).click();
  await expect(page.locator(".tvg-screen iframe")).toHaveAttribute("src", /DMlive00001/);
  await expect(bar.getByRole("slider", { name: "Volume" })).toHaveValue("25");
  // And a replay has the same control.
  await page.goto(`/tv?yt=all&watch=cJA4RJ5teuw`);
  await expect(page.locator(".tvg-onscreen")).toHaveText("Replay");
  await expect(page.locator(".tvg-screen iframe")).toHaveAttribute("src", /enablejsapi=1/);
  await expect(page.locator(".tvg-screen-bar").getByRole("slider", { name: "Volume" })).toHaveValue("25");
});

test("volume: where pages can't set volume (iPhone/iPad) only the mute button shows", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLMediaElement.prototype, "volume", { get: () => 1, set: () => undefined, configurable: true });
  });
  await mockTv(page, { status: LIVE_TRACKS, playback: trackPlayback });
  await fakePlayer(page);
  await page.goto("/tv");
  const bar = page.locator(".tvg-screen-bar");
  await expect(bar.getByRole("button", { name: "Mute" })).toBeVisible();
  await expect(bar.getByRole("slider")).toHaveCount(0);
});

test("volume: no control while nothing plays", async ({ page }) => {
  await mockTv(page);
  await page.goto("/tv");
  await expect(page.getByRole("heading", { name: "No live broadcast right now" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Volume" })).toHaveCount(0);
});

for (const width of [320, 375, 414]) {
  test(`volume phone ${width}px: the control stays on one row, 44px targets, no overflow`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await mockTv(page, { status: LIVE_TRACKS, playback: trackPlayback });
    await fakePlayer(page);
    await page.goto("/tv");
    const bar = page.locator(".tvg-screen-bar");
    await expect(bar.getByRole("slider", { name: "Volume" })).toHaveCount(0);
    await expect(bar.getByRole("button", { name: "Cast to TV" })).toBeVisible();
    await expect(bar.locator(".tvg-bar-title")).toContainText("Los Alamitos");
    await noOverflow(page);
    const button = (await bar.getByRole("button", { name: "Mute" }).boundingBox())!;
    const badge = (await bar.locator(".tvg-onscreen").boundingBox())!;
    const title = (await bar.locator(".tvg-bar-title").boundingBox())!;
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(title.width).toBeGreaterThan(100);
    expect(await bar.locator(".tvg-bar-title").evaluate((node) => node.scrollWidth <= node.clientWidth + 1 || (node.textContent ?? "").includes("Los Alamitos"))).toBeTruthy();
    expect(Math.abs((button.y + button.height / 2) - (badge.y + badge.height / 2))).toBeLessThan(6);
    expect(title.y).toBeGreaterThanOrEqual(badge.y + badge.height - 1);
    // The video below the strip stays 16:9.
    const video = (await page.locator(".tvg-player").boundingBox())!;
    expect(Math.abs(video.height - (video.width * 9) / 16)).toBeLessThan(2);
  });
}

test("phone 390px: title, replay filters, top tracks, and tabs stay fully readable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockTv(page, { status: LIVE_TRACKS, playback: trackPlayback, youtube: YT });
  await stubYouTube(page);
  await page.goto("/tv");
  const title = page.locator(".tvg-bar-title");
  await expect(title).toContainText("Los Alamitos");
  expect(await title.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBeTruthy();
  await expect(page.locator(".tvg-live-poster")).toHaveCount(1);
  await expect(page.locator(".tvg-live-poster")).not.toContainText("Los Alamitos");
  await expect(page.locator(".tvg-live-poster")).not.toContainText("Race 4");
  const search = page.getByRole("searchbox", { name: "Search for a horse in live races and replays" });
  await expect(search).toHaveAttribute("placeholder", "Find a horse");
  expect(await search.evaluate((node) => {
    const style = getComputedStyle(node);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    ctx.font = style.font;
    return ctx.measureText(node.getAttribute("placeholder") ?? "").width <= node.clientWidth + 1;
  })).toBeTruthy();
  const delMar = page.getByRole("list", { name: "Tracks live now" }).getByRole("button", { name: /Del Mar/ });
  await expect(delMar).toContainText("Sunday, November 22 at Del Mar");
  expect(await delMar.locator("small").first().evaluate((node) => node.scrollWidth <= node.clientWidth + 1 && getComputedStyle(node).textOverflow !== "ellipsis")).toBeTruthy();
  await expect(page.locator(".tvg-screen-bar").getByRole("slider", { name: "Volume" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mute" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cast to TV" })).toBeVisible();

  const row = page.locator(".tvg-shelf-row");
  await expect(page.getByRole("heading", { name: "Top tracks" })).toBeVisible();
  const rowBox = (await row.boundingBox())!;
  for (const index of [0, 1]) {
    const card = row.locator(".tvg-shelf-card").nth(index);
    const cardBox = (await card.boundingBox())!;
    expect(cardBox.x + cardBox.width, `Top tracks card ${index + 1} fits the row`).toBeLessThanOrEqual(rowBox.x + rowBox.width + 1);
    for (const text of await card.locator(".wk-brand strong, .wk-brand small, .wk-brand b").all()) {
      expect(await text.evaluate((node) => node.scrollWidth <= node.clientWidth + 1 && node.scrollHeight <= node.clientHeight + 1), await text.innerText()).toBeTruthy();
    }
    await expect(card.locator(".wk-brand strong")).toHaveText(index === 0 ? "Los Alamitos Race Course" : "Red Shores");
    await expect(card.locator(".wk-brand b")).toHaveText("STAYBLZ.");
  }

  await page.goto("/tv?yt=all&tab=replays");
  const intro = page.locator(".tvg-replays-intro");
  await expect(intro).toContainText("Race cards and replays from the tracks' own YouTube channels");
  const introBox = (await intro.boundingBox())!;
  const replaysBox = (await page.getByRole("region", { name: "Replays" }).boundingBox())!;
  expect(introBox.width, "Replays intro uses the full card width").toBeGreaterThan(replaysBox.width * 0.8);
  await page.getByRole("button", { name: "Everything", exact: true }).click();
  const replayCard = page.getByRole("region", { name: "Replays" }).locator(".tvg-card").first();
  const badge = replayCard.locator(".tvg-thumb-top .tvg-chip-channel");
  const play = replayCard.locator(".tile-play");
  await expect(badge).toContainText("Los Alamitos Race Course");
  expect(await badge.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBeTruthy();
  const badgeBox = (await badge.boundingBox())!;
  const playBox = (await play.boundingBox())!;
  expect(badgeBox.x + badgeBox.width, "channel badge stays clear of the play button").toBeLessThanOrEqual(playBox.x - 2);
  const previewMeta = page.locator(".tvg-card").filter({ hasText: "Preview show" }).locator(".tvg-meta");
  await expect(previewMeta).toContainText("YouTube");
  expect(await previewMeta.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBeTruthy();
  const single = page.getByRole("button", { name: "Single races", exact: true });
  await expect(single).toBeVisible();
  await expect(single).toHaveText("Single races");
  const singleBox = (await single.boundingBox())!;
  expect(singleBox.x + singleBox.width).toBeLessThanOrEqual(390.5);
  expect(await single.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBeTruthy();

  for (const name of ["Live", "Replays", "Workouts", "Sales", "Shows"]) {
    const tab = page.getByRole("tab", { name });
    await tab.scrollIntoViewIfNeeded();
    const box = (await tab.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390.5);
    expect(await tab.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), `${name} is not clipped`).toBeTruthy();
  }
  await noOverflow(page);
});

/* ---------- Broadcast search: what the card shows, words in any order ---------- */

// Finger Lakes, as on the live Replays list: the card reads "Tuesday race card", "Tue, Nov 24, 2026", "Finger Lakes",
// but the raw YouTube title says none of that. A single-race clip from the same day names a horse in its title.
const FL = "UCrz1qpBkxIfPzgirQwLMgtw";
const FL_CARD = {
  id: "FLtue24card",
  channelId: FL,
  title: "Finger Lakes Racing | Live Stream 11-24-2026",
  kind: "card",
  heading: "Tuesday race card",
  publishedAt: "2026-11-25T03:12:00.000Z",
  raceDay: "2026-11-24",
  races: 9,
  firstPost: "1:30 PM",
  highlight: null,
  description: "9 Races starting at 1:30 PM.",
  views: 47453,
  durationSec: 27703,
  wasLive: true,
};
const FL_RACE = {
  id: "FLrace05xyz",
  channelId: FL,
  title: "Finger Lakes Race 5 - November 24, 2026 - Lucky Strike Again",
  kind: "race",
  heading: "Finger Lakes Race 5 - November 24, 2026 - Lucky Strike Again",
  publishedAt: "2026-11-24T21:40:00.000Z",
  raceDay: "2026-11-24",
  races: null,
  firstPost: null,
  highlight: null,
  description: "",
  views: 312,
  durationSec: 140,
  wasLive: false,
};
const SEARCH_YT = {
  status: 200,
  json: {
    channels: [
      ...YT.json.channels,
      { id: FL, name: "Finger Lakes", url: `https://www.youtube.com/channel/${FL}`, track: "Finger Lakes Gaming & Racetrack", breed: "Thoroughbred", streamsCards: true },
    ],
    videos: [FL_CARD, FL_RACE, ...YT.json.videos],
  },
};

const replaysRegion = (page: Page) => page.getByRole("region", { name: "Replays" });
const replayCards = (page: Page) => replaysRegion(page).locator(".tvg-card:not(.tvg-skeleton)");
const finderRegion = (page: Page) => page.getByRole("region", { name: "Horse finder" });
// The TV page's own search (the site header has another Search box).
const tvSearch = (page: Page) => page.locator("form.tvg-search");

async function openSearch(page: Page, query: string, extra = "") {
  await mockTv(page, { youtube: SEARCH_YT });
  await stubYouTube(page);
  await page.goto(`/tv?tab=replays&horse=${encodeURIComponent(query)}${extra}`);
}

test("search: the card heading finds the broadcast", async ({ page }) => {
  await openSearch(page, "Tuesday race card");
  await expect(replayCards(page)).toHaveCount(1);
  await expect(replaysRegion(page).getByRole("heading", { name: "Tuesday race card" })).toBeVisible();
  await expect(page.locator(".tvg-count")).toContainText("1 video from all channels matching “Tuesday race card”");
});

test("search: channel name and track name find the channel's broadcasts", async ({ page }) => {
  await openSearch(page, "Finger Lakes");
  await expect(replayCards(page)).toHaveCount(2);
  await expect(replaysRegion(page).getByRole("heading", { name: "Tuesday race card" })).toBeVisible();
  await expect(replaysRegion(page).getByRole("heading", { name: "Sunday night card" })).toHaveCount(0);

  await tvSearch(page).getByRole("searchbox", { name: "Search for a horse in live races and replays" }).fill("Gaming Racetrack");
  await tvSearch(page).getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/horse=Gaming\+Racetrack/);
  await expect(replayCards(page)).toHaveCount(2);
});

test("search: the date as the card shows it, the long form and the ISO form all match", async ({ page }) => {
  await openSearch(page, "Tue, Nov 24, 2026");
  await expect(replayCards(page)).toHaveCount(2);
  for (const query of ["November 24", "Nov 24th", "2026-11-24", "11/24/2026"]) {
    await page.goto(`/tv?tab=replays&horse=${encodeURIComponent(query)}`);
    await expect(replayCards(page), query).toHaveCount(2);
    await expect(replaysRegion(page).getByRole("heading", { name: "Sunday night card" }), query).toHaveCount(0);
  }
});

test("search: words match in any order", async ({ page }) => {
  await openSearch(page, "card race Tuesday");
  await expect(replayCards(page)).toHaveCount(1);
  await expect(replaysRegion(page).getByRole("heading", { name: "Tuesday race card" })).toBeVisible();
});

test("search: heading and date together find the Finger Lakes card (the reported search)", async ({ page }) => {
  await openSearch(page, "Tuesday race card Tue, Nov 24, 2026");
  await expect(replayCards(page)).toHaveCount(1);
  await expect(replaysRegion(page).getByRole("heading", { name: "Tuesday race card" })).toBeVisible();
  await expect(replaysRegion(page).getByText("No broadcasts match.")).toHaveCount(0);
});

test("search: with no type picked it looks through every type, not only race cards", async ({ page }) => {
  await openSearch(page, "Lucky Strike");
  await expect(page.getByRole("button", { name: "Everything", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page).not.toHaveURL(/type=/);
  await expect(replayCards(page)).toHaveCount(1);
  await expect(replaysRegion(page).locator(".tvg-card .tvg-thumb-top")).toContainText("Race replay");
});

test("search: a type picked by the viewer still applies", async ({ page }) => {
  await openSearch(page, "Finger Lakes", "&type=card");
  await expect(page.getByRole("button", { name: "Race cards", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(replayCards(page)).toHaveCount(1);
  await expect(replaysRegion(page).getByRole("heading", { name: "Tuesday race card" })).toBeVisible();

  await page.getByRole("button", { name: "Single races", exact: true }).click();
  await expect(page).toHaveURL(/type=race/);
  await expect(replayCards(page)).toHaveCount(1);
  await expect(replaysRegion(page).locator(".tvg-card .tvg-thumb-top")).toContainText("Race replay");
});

test("no search: All channels still opens on race cards; clearing a search goes back to it", async ({ page }) => {
  await mockTv(page, { youtube: SEARCH_YT });
  await stubYouTube(page);
  await page.goto("/tv?tab=replays");
  await expect(page.getByRole("button", { name: "Race cards", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".tvg-count")).toContainText("2 race cards from all channels");

  await tvSearch(page).getByRole("searchbox", { name: "Search for a horse in live races and replays" }).fill("Lucky Strike");
  await tvSearch(page).getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("button", { name: "Everything", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(replayCards(page)).toHaveCount(1);
  await tvSearch(page).getByRole("button", { name: "Clear search" }).click();
  await expect(page).not.toHaveURL(/horse=/);
  await expect(page.getByRole("button", { name: "Race cards", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".tvg-count")).toContainText("2 race cards from all channels");
});

test("horse finder: matching broadcasts are not horse matches, and lead to Replays", async ({ page }) => {
  await openSearch(page, "Tuesday race card Tue, Nov 24, 2026", `&yt=${CH}`);
  const finder = finderRegion(page);
  await expect(finder).toContainText("No horse in a live race or replay is named “Tuesday race card Tue, Nov 24, 2026”.");
  await expect(finder.locator(".tvg-finder-list")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Not found yet" })).toHaveCount(0);
  const broadcasts = finder.getByRole("group", { name: "Matching broadcasts" });
  await expect(broadcasts).toContainText("1 broadcast matches “Tuesday race card Tue, Nov 24, 2026”");

  // Los Alamitos is picked, which hides the match: the button clears the channel so the match shows.
  await expect(replayCards(page)).toHaveCount(0);
  await broadcasts.getByRole("button", { name: "See matching replays" }).click();
  await expect(page).toHaveURL(/tab=replays/);
  await expect(page).not.toHaveURL(/yt=/);
  await expect(replayCards(page)).toHaveCount(1);
  await expect(replaysRegion(page).getByRole("heading", { name: "Tuesday race card" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Replays", exact: true })).toBeInViewport();
});

test("horse finder: Not found yet only when no horse and no broadcast matches", async ({ page }) => {
  await openSearch(page, "Zzyzx Nowhere");
  const finder = finderRegion(page);
  await expect(finder).toContainText("Nothing in a live race or replay is named “Zzyzx Nowhere”.");
  await expect(page.getByRole("region", { name: "Not found yet" })).toBeVisible();
  await expect(finder.getByRole("group", { name: "Matching broadcasts" })).toHaveCount(0);
  await expect(replaysRegion(page).getByText("No broadcasts match.")).toBeVisible();
});

test("horse finder: Close dismisses the panel and returns to the search box", async ({ page }) => {
  await openSearch(page, "Zzyzx Nowhere");
  const finder = finderRegion(page);
  await expect(finder).toBeVisible();
  await finder.getByRole("button", { name: "Close Horse finder" }).click();
  await expect(finderRegion(page)).toHaveCount(0);
  await expect(page).not.toHaveURL(/horse=/);
  await expect(searchBox(page)).toHaveValue("");
  await expect(searchBox(page)).toBeFocused();
});

test("horse finder: a Did you mean pill runs that search on TV", async ({ page }) => {
  await mockTv(page, { youtube: SEARCH_YT });
  await stubYouTube(page);
  await page.route("**/api/search/catalog**", (route) =>
    route.fulfill({ json: { suggestions: ["Lorna B"] } }),
  );
  await page.goto("/tv?tab=replays&horse=Lousinana");
  await expect(page.getByRole("region", { name: "Not found yet" })).toBeVisible();
  await page.getByRole("button", { name: "Lorna B" }).click();
  await expect(page).toHaveURL(/horse=Lorna\+B/);
  await expect(searchBox(page)).toHaveValue("Lorna B");
  await expect(finderRegion(page)).toContainText("Lorna B");
});

/* ---------- Typing in the search box: no lost letters; Clear and Back/Forward still drive the box ---------- */

// About as many broadcasts as production loads (22 channels × 15), so each address update takes real work.
const MANY_YT = {
  status: 200,
  json: {
    channels: SEARCH_YT.json.channels,
    videos: [
      ...SEARCH_YT.json.videos,
      ...Array.from({ length: 330 }, (_, i) => ({
        ...FL_RACE,
        id: `vid${String(i).padStart(8, "0")}`,
        title: `Finger Lakes Race ${(i % 10) + 1} - clip ${i}`,
        heading: `Finger Lakes Race ${(i % 10) + 1} - clip ${i}`,
        description: "Pick 6 carryover and late Pick 4.",
      })),
    ],
  },
};
const searchBox = (page: Page) => tvSearch(page).getByRole("searchbox", { name: "Search for a horse in live races and replays" });

for (const delay of [150, 250, 300, 400]) {
  test(`typing "november" one key every ${delay}ms keeps every letter`, async ({ page }) => {
    await mockTv(page, { youtube: MANY_YT });
    await stubYouTube(page);
    await page.goto("/tv?tab=replays");
    await expect(page.locator(".tvg-count")).toBeVisible();
    await searchBox(page).click();
    await searchBox(page).pressSequentially("november", { delay });
    // The box's own address updates never take letters back out of the box.
    await expect(page).toHaveURL(/horse=november(&|$)/);
    await expect(searchBox(page)).toHaveValue("november");
  });
}

test("search box: Clear search empties the box and the address, and typing works again after", async ({ page }) => {
  await mockTv(page, { youtube: SEARCH_YT });
  await stubYouTube(page);
  await page.goto("/tv?tab=replays");
  await searchBox(page).fill("november");
  await expect(page).toHaveURL(/horse=november/);
  await expect(finderRegion(page)).toBeVisible();

  await tvSearch(page).getByRole("button", { name: "Clear search" }).click();
  await expect(searchBox(page)).toHaveValue("");
  await expect(page).not.toHaveURL(/horse=/);
  await expect(finderRegion(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Race cards", exact: true })).toHaveAttribute("aria-pressed", "true");

  await searchBox(page).pressSequentially("lucky", { delay: 250 });
  await expect(page).toHaveURL(/horse=lucky(&|$)/);
  await expect(searchBox(page)).toHaveValue("lucky");
});

test("search box: Back and Forward bring back each entry's search", async ({ page }) => {
  await mockTv(page, { youtube: SEARCH_YT });
  await stubYouTube(page);
  await page.goto("/tv?tab=replays");
  await searchBox(page).fill("november");
  await expect(page).toHaveURL(/horse=november/);

  // Watching a replay adds a history entry; a new search then replaces that entry's ?horse=.
  await page.getByRole("button", { name: /Watch replay: Tuesday race card/ }).click();
  await expect(page).toHaveURL(/watch=FLtue24card/);
  await searchBox(page).fill("Lucky Strike");
  await expect(page).toHaveURL(/horse=Lucky\+Strike/);

  await page.goBack();
  await expect(page).not.toHaveURL(/watch=/);
  await expect(page).toHaveURL(/horse=november/);
  await expect(searchBox(page)).toHaveValue("november");

  await page.goForward();
  await expect(page).toHaveURL(/watch=FLtue24card/);
  await expect(page).toHaveURL(/horse=Lucky\+Strike/);
  await expect(searchBox(page)).toHaveValue("Lucky Strike");
});

/* ---------- Matching rules: partial words, filler words, dates kept to the broadcast's own date ---------- */

test("search: words of 4+ letters match inside a word; shorter words and numbers don't", async ({ page }) => {
  // "lamitos" is inside "Alamitos": the Los Alamitos card and preview show.
  await openSearch(page, "lamitos");
  await expect(replayCards(page)).toHaveCount(2);
  await expect(replaysRegion(page).getByRole("heading", { name: "Sunday night card" })).toBeVisible();
  // "ace" (3 letters) must start a word, so "race" doesn't count; "202" must be a whole number, so "2026" doesn't.
  for (const query of ["ace", "202"]) {
    await page.goto(`/tv?tab=replays&horse=${encodeURIComponent(query)}`);
    await expect(replaysRegion(page).getByText("No broadcasts match."), query).toBeVisible();
  }
});

test("search: filler words are left out, unless they're all that was typed", async ({ page }) => {
  // "for" and "the" appear nowhere on the Finger Lakes card; left out, the rest still finds it.
  await openSearch(page, "race card for the Finger Lakes");
  await expect(replayCards(page)).toHaveCount(1);
  await expect(replaysRegion(page).getByRole("heading", { name: "Tuesday race card" })).toBeVisible();
  // Only filler typed: it is searched as typed, not dropped (which would list everything).
  await page.goto("/tv?tab=replays&horse=the");
  await expect(replayCards(page)).toHaveCount(1);
  await expect(replaysRegion(page).getByRole("heading", { name: "Preview show" })).toBeVisible();
});

test("search: date words must be the broadcast's own date, not numbers elsewhere on its card", async ({ page }) => {
  // The Nov 24 clip of race 5 is not a Nov 5 broadcast.
  await openSearch(page, "Nov 5");
  await expect(replaysRegion(page).getByText("No broadcasts match.")).toBeVisible();
  // "Race 5" is card text and "November 24" is the date: only that clip matches.
  await page.goto(`/tv?tab=replays&horse=${encodeURIComponent("Race 5 November 24")}`);
  await expect(replayCards(page)).toHaveCount(1);
  await expect(replaysRegion(page).locator(".tvg-card .tvg-thumb-top")).toContainText("Race replay");
  // A weekday has to be the broadcast's own weekday (Nov 24, 2026 was a Tuesday).
  await page.goto(`/tv?tab=replays&horse=${encodeURIComponent("Sunday 24")}`);
  await expect(replaysRegion(page).getByText("No broadcasts match.")).toBeVisible();
});

test("horse finder: the broadcast count is what Replays shows after See matching replays", async ({ page }) => {
  // Red Shores is picked, and it holds only 1 of the 5 November broadcasts.
  await openSearch(page, "November", `&yt=${CH2}`);
  await expect(replayCards(page)).toHaveCount(1);
  const broadcasts = finderRegion(page).getByRole("group", { name: "Matching broadcasts" });
  await expect(broadcasts).toContainText("5 broadcasts match “November”");
  await broadcasts.getByRole("button", { name: "See matching replays" }).click();
  await expect(page).not.toHaveURL(/yt=/);
  await expect(replayCards(page)).toHaveCount(5);
  await expect(page.locator(".tvg-count")).toContainText("5 videos from all channels");
});

for (const width of [320, 375]) {
  test(`phone ${width}px: the matching-broadcasts card wraps on screen with a 44px button`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await openSearch(page, "Finger Lakes Gaming Racetrack Tuesday race card November");
    const card = finderRegion(page).getByRole("group", { name: "Matching broadcasts" });
    await expect(card).toBeVisible();
    await noOverflow(page);
    const box = (await card.boundingBox())!;
    const button = (await card.getByRole("button", { name: "See matching replays" }).boundingBox())!;
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(button.x).toBeGreaterThanOrEqual(box.x);
    expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
  });
}

/* ---------- Cast to TV and Live now thumbnails ---------- */

const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==",
  "base64",
);

test("cast: YouTube live opens a frosted popover with Open in YouTube to Cast", async ({ page }) => {
  await mockTv(page, { status: LIVE_TRACKS, playback: trackPlayback, youtube: YT });
  await stubYouTube(page);
  await page.goto("/tv");
  const bar = page.locator(".tvg-screen-bar");
  const cast = bar.getByRole("button", { name: "Cast to TV" });
  await expect(cast).toBeVisible();
  await expect(bar.getByRole("group", { name: "Volume" })).toBeVisible();
  await cast.click();
  const pop = page.getByRole("dialog", { name: "Cast to TV" });
  await expect(pop).toBeVisible();
  await expect(pop.getByRole("link", { name: "Open in YouTube to Cast" })).toHaveAttribute("href", "https://www.youtube.com/watch?v=LIVEvideo01");
  await expect(pop).toContainText("Chrome or Edge");
  await expect(pop).toContainText("AirPlay or Screen Mirroring");
  const close = pop.getByRole("button", { name: "Close cast options" });
  expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await close.click();
  await expect(pop).toHaveCount(0);
  await cast.click();
  await expect(pop).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pop).toHaveCount(0);
  await cast.click();
  await expect(pop).toBeVisible();
  await page.locator(".tvg-hero").click();
  await expect(pop).toHaveCount(0);
});

test("cast: a YouTube replay uses the same popover and watch link", async ({ page }) => {
  await mockTv(page, { youtube: YT });
  await stubYouTube(page);
  await page.goto("/tv?yt=all&watch=cJA4RJ5teuw");
  await page.locator(".tvg-screen-bar").getByRole("button", { name: "Cast to TV" }).click();
  await expect(page.getByRole("dialog", { name: "Cast to TV" }).getByRole("link", { name: "Open in YouTube to Cast" })).toHaveAttribute(
    "href",
    "https://www.youtube.com/watch?v=cJA4RJ5teuw",
  );
});

test("cast: HLS AirPlay picker runs when the browser offers it", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __airplay?: number }).__airplay = 0;
    Object.defineProperty(HTMLMediaElement.prototype, "webkitShowPlaybackTargetPicker", {
      configurable: true,
      value: () => {
        (window as unknown as { __airplay?: number }).__airplay = ((window as unknown as { __airplay?: number }).__airplay ?? 0) + 1;
      },
    });
  });
  await mockTv(page, {
    status: { state: "live", title: "Featured card", startsAt: null, featured: true },
    playback: { status: 200, json: { url: "https://stream.test/live.m3u8", title: "Featured card" } },
  });
  await page.route("https://stream.test/**", (route) => route.fulfill({ status: 200, body: "" }));
  await page.goto("/tv");
  await expect(page.locator("video.tv-video")).toBeVisible();
  await page.getByRole("button", { name: "Cast to TV" }).click();
  expect(await page.evaluate(() => (window as unknown as { __airplay?: number }).__airplay)).toBe(1);
  await expect(page.getByRole("dialog", { name: "Cast to TV" })).toHaveCount(0);
});

test("cast: HLS without AirPlay or Remote Playback opens the helpful popover", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLMediaElement.prototype, "remote", { configurable: true, get: () => undefined });
  });
  await mockTv(page, {
    status: { state: "live", title: "Featured card", startsAt: null, featured: true },
    playback: { status: 200, json: { url: "https://stream.test/live.m3u8", title: "Featured card" } },
  });
  await page.route("https://stream.test/**", (route) => route.fulfill({ status: 200, body: "" }));
  await page.goto("/tv");
  await page.getByRole("button", { name: "Cast to TV" }).click();
  const pop = page.getByRole("dialog", { name: "Cast to TV" });
  await expect(pop).toBeVisible();
  await expect(pop.getByRole("link", { name: "Open in YouTube to Cast" })).toHaveCount(0);
  await expect(pop).toContainText("Cast to send this Stayblz tab");
});

test("live now: YouTube hq thumbnail covers the card, with poster fallback", async ({ page }) => {
  const thumbs: string[] = [];
  await mockTv(page, { status: LIVE_TRACKS, playback: trackPlayback, youtube: YT });
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<html></html>" }));
  await page.route("https://i.ytimg.com/**", (route) => {
    const url = route.request().url();
    thumbs.push(url);
    const cors = { "Access-Control-Allow-Origin": "*" };
    if (url.includes("/LIVEvideo01/hqdefault.jpg")) return route.fulfill({ status: 200, contentType: "image/jpeg", body: JPEG, headers: cors });
    if (url.includes("/DMlive00001/hqdefault.jpg")) return route.fulfill({ status: 404, body: "", headers: cors });
    return route.fulfill({ status: 404, body: "", headers: cors });
  });
  await page.goto("/tv");
  const liveNow = page.getByRole("region", { name: "Live now" });
  const alamitos = liveNow.getByRole("button", { name: "Watch live: Los Alamitos Race Course" });
  await expect(alamitos.locator(".tvg-live-thumb")).toHaveAttribute("src", "https://i.ytimg.com/vi/LIVEvideo01/hqdefault.jpg");
  await expect(alamitos.locator(".tvg-brand-poster")).toHaveCount(0);
  const delMar = liveNow.getByRole("button", { name: "Watch live: Del Mar" });
  await expect(delMar.locator(".tvg-live-thumb")).toHaveCount(0);
  await expect(delMar.locator(".tvg-brand-poster")).toContainText("Del Mar");
  expect(thumbs.some((url) => url.includes("maxresdefault.jpg"))).toBeFalsy();
});

test("live now: YouTube's gray placeholder falls back to the branded poster", async ({ page }) => {
  const gray = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAHgAAABaCAIAAAD8YgW4AAAAiUlEQVR42u3QMQ0AAAwDoPpPRdfFsgMkkHIiCkSLRrRo0YgWjWjRohEtGtGiRSNaNKJFi0a0aESLFo1o0YgWLRrRohEtWjSiRSNatGhEi0a0aNGIFo1o0aIRLRrRokUjWjSiRYtGtGhEixaNaNGIFi0a0aIRLVo0okUjWrRoRItGtGjRiBaN6C8GLV06zAAb6uIAAAAASUVORK5CYII=",
    "base64",
  );
  await mockTv(page, { status: { ...LIVE_TRACKS, live: [(LIVE_TRACKS.live as unknown[])[0]] }, playback: trackPlayback, youtube: YT });
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<html></html>" }));
  await page.route("https://i.ytimg.com/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "image/png",
      body: gray,
      headers: { "Access-Control-Allow-Origin": "*" },
    }),
  );
  await page.goto("/tv");
  const liveNow = page.getByRole("region", { name: "Live now" });
  await expect(liveNow.locator(".tvg-brand-poster")).toContainText("Los Alamitos");
  await expect(liveNow.locator(".tvg-live-thumb")).toHaveCount(0);
});

test("live now: missing thumbnails fall back to the branded poster", async ({ page }) => {
  await mockTv(page, { status: { ...LIVE_TRACKS, live: [{ ...(LIVE_TRACKS.live as { channelId: string }[])[0], videoId: undefined }] }, playback: trackPlayback, youtube: YT });
  await stubYouTube(page);
  await page.goto("/tv");
  await expect(page.getByRole("region", { name: "Live now" }).locator(".tvg-brand-poster")).toContainText("Los Alamitos");
});

test("live now: a single live track card stays compact on a wide screen", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockTv(page, { status: { ...LIVE_TRACKS, live: [(LIVE_TRACKS.live as unknown[])[0]] }, playback: trackPlayback, youtube: YT });
  await stubYouTube(page);
  await page.goto("/tv");
  const liveNow = page.getByRole("region", { name: "Live now" });
  await expect(liveNow).toContainText("1 track is racing live on YouTube");
  await expect(liveNow.locator(".tvg-card")).toHaveCount(1);
  await expect(liveNow.locator(".tvg-live-solo-note")).toContainText("Los Alamitos");
  const section = (await liveNow.boundingBox())!;
  const card = (await liveNow.locator(".tvg-card").boundingBox())!;
  expect(card.width).toBeLessThanOrEqual(760);
  expect(card.width).toBeLessThan(section.width * 0.85);
  await noOverflow(page);
});

for (const width of [390, 768, 1280, 1440]) {
  test(`cast and live now ${width}px: 44px cast target, no overflow, light and dark`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockTv(page, { status: LIVE_TRACKS, playback: trackPlayback, youtube: YT });
    await stubYouTube(page);
    for (const theme of ["light", "dark"] as const) {
      await page.addInitScript((value) => localStorage.setItem("stayblz.theme", value), theme);
      await page.goto("/tv");
      const cast = page.locator(".tvg-screen-bar").getByRole("button", { name: "Cast to TV" });
      await expect(cast).toBeVisible();
      const box = (await cast.boundingBox())!;
      expect(Math.round(box.height)).toBeGreaterThanOrEqual(44);
      expect(Math.round(box.width)).toBeGreaterThanOrEqual(44);
      await noOverflow(page);
      await cast.click();
      await expect(page.getByRole("dialog", { name: "Cast to TV" })).toBeVisible();
      await noOverflow(page);
      await page.keyboard.press("Escape");
    }
  });
}
