import { expect, test } from "@playwright/test";

const ME = "11111111-1111-4111-8111-111111111111";
const STUB = "44444444-4444-4444-8444-444444444441";
const MINE = "22222222-2222-4222-8222-222222222222";
const CLIP = "55555555-5555-4555-8555-555555555555";

const horse = {
  id: STUB,
  name: "Cmhowaboutthemcowboy",
  breed: "quarter_horse",
  status: "unclaimed",
  claimCta: true,
  followerCount: 2,
  following: false,
  clips: [{
    id: CLIP,
    title: "Morning work",
    credit: "Los Alamitos",
    date: "2026-12-12",
    time: "21.4",
    horse_name: "Cmhowaboutthemcowboy",
    matchLabel: null,
  }],
};

test("an unclaimed workout horse can be followed and claimed", async ({ page }) => {
  const calls: string[] = [];
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { workoutHorseIndex: true, workoutVideos: true } });
    if (path === `/api/workout-horses/${STUB}` && request.method() === "GET") return route.fulfill({ json: { horse } });
    if (path === "/api/tv/horses") return route.fulfill({ json: { horses: [
      { id: "66666666-6666-4666-8666-666666666661", name: "Quiet Ribbon" },
      { id: "66666666-6666-4666-8666-666666666662", name: "North Ledger" },
      { id: "66666666-6666-4666-8666-666666666663", name: "Golden Boi" },
    ] } });
    if (path === `/api/workout-horses/${STUB}/follow` && request.method() === "POST") {
      calls.push("follow");
      return route.fulfill({ json: { following: true } });
    }
    if (path === `/api/workout-horses/${STUB}/follow` && request.method() === "DELETE") return route.fulfill({ json: { following: false } });
    if (path === `/api/workout-horses/${STUB}/confirm` && request.method() === "POST") {
      calls.push("confirm");
      return route.fulfill({ json: { redirect: { horseId: MINE }, claimCta: false } });
    }
    if (path === "/api/community/me") return route.fulfill({ json: { person: { id: ME, name: "Jason" }, settings: {} } });
    if (path === `/api/community/people/${ME}/horses`) {
      return route.fulfill({ json: { horses: [{ id: MINE, name: "My Cowboy", breed: "Quarter Horse", mine: true, sex: "gelding", stats: {} }], restricted: false } });
    }
    if (path === `/api/community/horses/${MINE}`) return route.fulfill({ json: { horse: { id: MINE, name: "My Cowboy", breed: "Quarter Horse", mine: true, owner: { id: ME, name: "Jason" }, stats: { starts: 0, wins: 0 }, images: [], records: [] } } });
    if (path.endsWith("/posts")) return route.fulfill({ json: { posts: [], next: null } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });

  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  for (const width of [390, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : width === 768 ? 1024 : 900 });
    await page.goto(`/workout-horses/${STUB}`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: "Cmhowaboutthemcowboy" })).toBeVisible();
    await expect(page.getByText("Loading this horse…")).toHaveCount(0);
    await expect(page.getByText("Workout horse · Los Alamitos")).toBeVisible();
    await expect(page.getByText("Quarter Horse", { exact: true })).toBeVisible();
    await expect(page.getByText("Unclaimed")).toBeVisible();
    await expect(page.getByText("Seen in 1 Los Alamitos workout")).toBeVisible();
    await expect(page.getByText("Suggested match")).toHaveCount(0);
    await expect(page.getByText("2026-12-12")).toBeVisible();
    await expect(page.getByText(":21.4", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Source: Los Alamitos" })).toHaveAttribute("href", "https://losalamitos.com/");
    await expect(page.getByRole("heading", { name: "Horses to watch" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Follow" })).toHaveCount(4);
    expect(await overflow()).toBeLessThanOrEqual(1);
    const frame = await page.locator(".wh-clip .wh-frame").boundingBox();
    expect(frame).toBeTruthy();
    if (width === 768) {
      expect(frame!.width).toBeLessThanOrEqual(640);
      expect(frame!.height).toBeLessThanOrEqual(Math.round(frame!.width * 9 / 16) + 2);
      const tile = await page.locator(".wh-watch .wh-frame").first().boundingBox();
      expect(tile!.height).toBeLessThanOrEqual(190);
    }
    if (width >= 1280) {
      expect(frame!.width).toBeLessThanOrEqual(560);
      expect(frame!.height).toBeLessThanOrEqual(Math.round(frame!.width * 9 / 16) + 4);
      await expect(page.locator(".wh-detail")).toBeVisible();
    }
    if (width === 390) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const covered = await page.evaluate(() => {
        const bar = document.querySelector(".gx-tabbar")?.getBoundingClientRect();
        const tile = document.querySelector(".wh-watch li:last-child")?.getBoundingClientRect();
        if (!bar || !tile) return "missing";
        const overlap = Math.min(bar.bottom, tile.bottom) - Math.max(bar.top, tile.top);
        return overlap > 8 ? `overlap ${Math.round(overlap)}` : "clear";
      });
      expect(covered).toBe("clear");
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await page.evaluate(() => {
      for (const animation of document.getAnimations()) {
        try { animation.finish(); } catch { /* A looping animation has no end. */ }
      }
    });
    await page.addStyleTag({ content: ".gx-header, .gx-sidebar, .gx-tabbar, .gx-shell.has-tabbar::after { position: static !important; }" });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator(".gx-shell").screenshot({ path: `/opt/cursor/artifacts/wh-horse-${width}.png` });
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".wh-head").getByRole("button", { name: "Follow" }).click();
  await expect(page.getByRole("button", { name: "Following" })).toHaveAttribute("aria-pressed", "true");
  expect(calls).toContain("follow");
  await page.getByRole("button", { name: "Is this your horse? Claim it" }).click();
  await page.getByRole("button", { name: "My Cowboy" }).click();
  await expect(page).toHaveURL(new RegExp(`/community/horses/${MINE}`));
  expect(calls).toContain("confirm");
});

test("every clip on the horse is listed, even when the spelling differs", async ({ page }) => {
  const other = "55555555-5555-4555-8555-555555555556";
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { workoutHorseIndex: true, workoutVideos: true } });
    if (path === `/api/workout-horses/${STUB}`) {
      return route.fulfill({ json: { horse: { ...horse, name: "Golden Warfighter", clips: [
        { ...horse.clips[0], horse_name: "GOLDEN WARFIGHTER", credit: "Video: Los Alamitos Race Course" },
        { ...horse.clips[0], id: other, title: "Second work", date: "2026-12-11", horse_name: "Golden  Warfighter" },
      ] } } });
    }
    if (path === "/api/tv/horses") return route.fulfill({ json: { horses: [] } });
    if (path === `/api/tv/workouts/${CLIP}`) {
      return route.fulfill({ json: { workout: {
        id: CLIP, title: "Morning work", horseName: "Golden Warfighter", sourceName: "Los Alamitos Race Course", sourceUrl: "https://losalamitos.com/work",
        track: "Los Alamitos", date: "2026-12-12", time: "21.4", category: "workouts",
        playback: { kind: "file", mediaPath: `/api/tv/workouts/${CLIP}/media`, posterPath: `/api/tv/workouts/${CLIP}/poster` },
      } } });
    }
    if (path === `/api/tv/workouts/${CLIP}/media`) return route.fulfill({ status: 200, contentType: "video/mp4", body: Buffer.from([]) });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.goto(`/workout-horses/${STUB}`);
  await expect(page.getByText("Seen in 2 Los Alamitos Race Course workouts")).toBeVisible();
  await expect(page.locator(".wh-clip")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Source: Los Alamitos Race Course" })).toBeVisible();
  await page.locator(".wh-clip").first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Play workout" }).click();
  const video = dialog.locator("video");
  await expect(video).toHaveAttribute("src", new RegExp(`/api/tv/workouts/${CLIP}/media`));
  await expect(video).not.toHaveAttribute("controls", "");
  await expect(dialog.locator(".wk-controls").getByRole("button", { name: /Play|Pause/ })).toBeVisible();
  await expect(dialog.getByRole("slider", { name: "Scrub" })).toBeVisible();
  const share = await dialog.getByRole("button", { name: "Share" }).boundingBox();
  expect(share!.width).toBeLessThanOrEqual(48);
  expect(share!.height).toBeGreaterThanOrEqual(44);
});

test("playback on the horse payload plays without a second workout request", async ({ page }) => {
  const detail: string[] = [];
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { workoutHorseIndex: true, workoutVideos: true } });
    if (path === `/api/workout-horses/${STUB}`) {
      return route.fulfill({ json: { horse: { ...horse, clips: [{
        ...horse.clips[0],
        posterUrl: `/api/tv/workouts/${CLIP}/poster`,
        playback: { kind: "file", mediaPath: `/api/tv/workouts/${CLIP}/media`, posterPath: `/api/tv/workouts/${CLIP}/poster` },
      }] } } });
    }
    if (path === "/api/tv/horses") return route.fulfill({ json: { horses: [] } });
    if (path === `/api/tv/workouts/${CLIP}`) { detail.push(path); return route.fulfill({ status: 500, json: { error: "should not be called" } }); }
    if (path === `/api/tv/workouts/${CLIP}/media`) return route.fulfill({ status: 200, contentType: "video/mp4", body: Buffer.from([]) });
    if (path === `/api/tv/workouts/${CLIP}/poster`) return route.fulfill({ contentType: "image/jpeg", body: Buffer.from([]) });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.goto(`/workout-horses/${STUB}`);
  await expect(page.locator(".wh-frame img")).toHaveAttribute("src", `/api/tv/workouts/${CLIP}/poster`);
  await page.locator(".wh-clip").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Play workout" }).click();
  await expect(dialog.locator("video")).toHaveAttribute("src", `/api/tv/workouts/${CLIP}/media`);
  expect(detail).toEqual([]);
});

test("a horse with no clips says so", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { workoutHorseIndex: true } });
    if (path === `/api/workout-horses/${STUB}`) return route.fulfill({ json: { horse: { ...horse, clips: [] } } });
    if (path === "/api/tv/horses") return route.fulfill({ json: { horses: [] } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.goto(`/workout-horses/${STUB}`);
  await expect(page.getByText("Seen in 0 Los Alamitos workouts")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No clips yet" })).toBeVisible();
});

test("the workout horse page is not found when the flag is off", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/session") return route.fulfill({ json: { user: { id: ME, username: "jason", displayName: "Jason", role: "member" } } });
    if (path === "/api/features") return route.fulfill({ json: { workoutHorseIndex: false } });
    return route.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await page.goto(`/workout-horses/${STUB}`);
  await expect(page.getByRole("heading", { name: "This page isn't on the card" })).toBeVisible();
});
