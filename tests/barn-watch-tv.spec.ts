import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page, type Route } from "@playwright/test";

const barnId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const stall1 = "stall.1";
const stall2 = "stall.2";
const pairingId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const sessionId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const fixtureDir = join(process.cwd(), "tests/fixtures/barn-watch");
const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };

function snapshotBody(alarm = false, partial: string[] = []) {
  return {
    serverTime: "2027-01-01T20:42:00.000Z",
    timezone: "America/Denver",
    barn: { name: "Supreme Q Racing" },
    display: { name: "House TV", expiresAt: "2027-03-02T20:00:00.000Z" },
    cameras: [
      {
        id: stall1,
        name: "Stall 1",
        mode: "foaling",
        status: "live",
        hasMain: true,
        hasSnapshot: false,
        isTest: false,
        mare: partial.includes("mare") ? null : { name: "Truge", dueDate: "2027-01-24", daysUntilDue: 23, postureLabel: "Watch closely" },
        health: { lastHeartbeatAt: "2027-01-01T20:42:00.000Z", videoOk: true, stale: false, outage: false },
      },
      {
        id: stall2,
        name: "Stall 2",
        mode: "watch",
        status: "live",
        hasMain: false,
        hasSnapshot: false,
        isTest: false,
        mare: null,
        health: { lastHeartbeatAt: "2027-01-01T20:42:00.000Z", videoOk: true, stale: false, outage: false },
      },
    ],
    mare: partial.includes("mare") ? null : { name: "Truge", dueDate: "2027-01-24", daysUntilDue: 23, postureLabel: "Watch closely" },
    alerts: alarm
      ? [
          {
            id: "alarm-1",
            cameraId: stall1,
            cameraName: "Stall 1",
            type: "foaling",
            severity: "critical",
            level: "critical",
            foalingGrade: true,
            at: "2027-01-01T09:14:00.000Z",
          },
        ]
      : [],
    recent: [],
    partial,
  };
}

async function fulfillHls(route: Route, path: string) {
  const name = path.split("/").pop() || "index.m3u8";
  const file = join(fixtureDir, name === "index.m3u8" ? "master.m3u8" : name);
  const body = readFileSync(file);
  const type = name.endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : name.endsWith(".mp4") || name.endsWith(".m4s") ? "video/mp4" : "video/mp2t";
  return route.fulfill({ status: 200, contentType: type, body });
}

async function mockTvApis(
  page: Page,
  opts: {
    signedIn?: boolean;
    approve?: boolean;
    alarm?: boolean;
    claimAfter?: number;
    partial?: string[];
    failApprove?: boolean;
    role?: "owner" | "manager" | "member";
    snapshotFail?: { current: boolean };
  } = {},
) {
  const state = {
    claims: 0,
    approved: false,
    failCount: 0,
    sessions: [] as { id: string; name: string; createdAt: string; lastSeenAt: string | null; expiresAt: string; revokedAt: string | null }[],
    pairings: [] as { id: string; name: string; createdAt: string; expiresAt: string }[],
  };
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      if (!opts.signedIn) return json({ error: "Sign in" }, 401);
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/features") {
      return json({ barnWatch: true, barnWatchTv: true, barnWatchCalls: true, reproduction: true });
    }
    if (path === "/api/workspaces") return json({ stables: [{ id: barnId, name: "Supreme Q Racing", role: opts.role ?? "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/inventory") return json({ items: [] });
    if (path === `/api/barns/${barnId}/cameras`) {
      return json([
        {
          id: stall1,
          name: "Stall 1",
          hasMain: true,
          hasSnapshot: false,
          status: "live",
          isTest: false,
          playbackPath: `/api/barns/${barnId}/cameras/${stall1}/hls/index.m3u8`,
          mainPlaybackPath: `/api/barns/${barnId}/cameras/${stall1}/hls/main/index.m3u8`,
          snapshotPath: null,
        },
      ]);
    }
    if (path === `/api/barns/${barnId}/watch-devices`) return json([]);
    if (path === `/api/barns/${barnId}/watch-events`) return json([]);
    if (path.startsWith(`/api/barns/${barnId}/cameras/`) && path.endsWith("/monitoring")) {
      return json({ mode: path.includes(stall2) ? "watch" : "foaling", sensitivity: "med", threshold: 1, timezone: "America/Denver", schedule: "always", zones: [], recipients: null });
    }
    if (path === "/api/tv/barn-watch/pairing" && method === "POST") {
      return json(
        {
          pairingId,
          code: "K7M4QX",
          displayCode: "K7M-4QX",
          claimSecret: "claim-secret",
          expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
          interval: 3,
        },
        201,
      );
    }
    if (path === "/api/tv/barn-watch/pairing/claim" && method === "POST") {
      state.claims += 1;
      if (!state.approved && state.claims < (opts.claimAfter ?? 2)) return json({ status: "pending" }, 202);
      state.approved = true;
      return json({
        status: "approved",
        barnId,
        display: { name: "House TV", expiresAt: "2027-03-02T20:00:00.000Z" },
      });
    }
    if (path === "/api/tv/barn-watch/snapshot") {
      if (opts.snapshotFail?.current) return json({ error: "The barn cameras could not be loaded." }, 503);
      if (!state.approved && !opts.signedIn) return json({ error: "This TV session is no longer valid.", code: "tv_session_invalid" }, 401);
      return json(snapshotBody(opts.alarm === true, opts.partial ?? []));
    }
    const tvToken = path.match(/^\/api\/tv\/barn-watch\/cameras\/([^/]+)\/token$/);
    if (tvToken && method === "POST") {
      const id = decodeURIComponent(tvToken[1] ?? stall1);
      return json({
        token: `tv-tok-${id}`,
        expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
        playbackPath: `/api/barns/${barnId}/cameras/${encodeURIComponent(id)}/hls/index.m3u8?t=tv-tok-${encodeURIComponent(id)}`,
      });
    }
    if (path.startsWith(`/api/barns/${barnId}/cameras/`) && path.includes("/hls/")) return fulfillHls(route, path);
    if (path === `/api/barns/${barnId}/watch-tv/pairings/approve` && method === "POST") {
      const body = route.request().postDataJSON() as { code?: string; name?: string };
      if (opts.failApprove || (body.code ?? "").replace(/[^A-Z0-9]/gi, "") !== "K7M4QX") {
        state.failCount += 1;
        return json({ error: "That pairing code is not valid.", code: "barn_watch_tv_code_invalid" }, 400);
      }
      state.pairings = [
        {
          id: pairingId,
          name: body.name || "House TV",
          createdAt: "2027-01-01T20:00:00.000Z",
          expiresAt: "2027-01-01T20:10:00.000Z",
        },
      ];
      return json({ ok: true, pairingId, name: body.name || "House TV", expiresAt: "2027-01-01T20:10:00.000Z" });
    }
    if (path === `/api/barns/${barnId}/watch-tv/pairings` && method === "GET") return json({ pairings: state.pairings });
    if (path === `/api/barns/${barnId}/watch-tv/pairings/${pairingId}` && method === "DELETE") {
      state.pairings = [];
      return json({ ok: true, pairing: { id: pairingId, name: "House TV", createdAt: "2027-01-01T20:00:00.000Z", expiresAt: "2027-01-01T20:00:00.000Z" } });
    }
    if (path === `/api/barns/${barnId}/watch-tv/sessions` && method === "GET") return json({ sessions: state.sessions });
    if (path === `/api/barns/${barnId}/watch-tv/sessions/${sessionId}` && method === "DELETE") {
      state.sessions = [];
      return json({ ok: true, session: { id: sessionId, name: "House TV", createdAt: "", lastSeenAt: null, expiresAt: "", revokedAt: "2027-01-01T21:00:00.000Z" } });
    }
    return json({ error: "Not mocked", path }, 404);
  });
  return state;
}

test("signed-out /tv/barn-watch pairs, then shows the foaling dashboard", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await mockTvApis(page);
  await page.goto("/tv/barn-watch");
  await expect(page.getByTestId("barn-watch-tv-code")).toHaveText("K7M-4QX", { timeout: 15_000 });
  await expect(page.getByText("On your phone, open Stayblz, then Barn Watch, then Pair a TV, and enter this code")).toBeVisible();
  await expect(page.getByTestId("barn-watch-tv-unlock")).toBeVisible();
  await page.getByTestId("barn-watch-tv-unlock").click();
  await expect(page.getByTestId("barn-watch-tv-dashboard")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: /Stall 1 · Foaling/ })).toBeVisible();
  await expect(page.getByTestId("barn-watch-tv-mare")).toContainText("Truge");
  await expect(page.getByText("Stall 2 · Just watch")).toBeVisible();
  await expect(page.getByTestId("barn-watch-tv-clock")).toBeVisible();
  await expect(page.getByRole("button", { name: /acknowledge/i })).toHaveCount(0);
  await expect(page.getByTestId("barn-watch-tv-mute")).toBeVisible();
  await expect(page.getByTestId("barn-watch-tv-fullscreen")).toBeVisible();
  await page.getByTestId("barn-watch-tv-mute").click();
  await expect(page.getByTestId("barn-watch-tv-mute")).toHaveText("Unmute alarm");
});

test("TV dashboard shows a critical banner and no acknowledge button", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "stayblz.barnWatchTv.session",
      JSON.stringify({ paired: true, barnId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", displayName: "House TV", expiresAt: "2027-03-02T20:00:00.000Z" }),
    );
  });
  const mock = await mockTvApis(page, { alarm: true, claimAfter: 1 });
  mock.approved = true;
  await page.goto("/tv/barn-watch");
  await expect(page.getByTestId("barn-watch-tv-alarm")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("barn-watch-tv-alarm")).toContainText("Stall 1");
  await expect(page.getByText("Acknowledge on your phone")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Acknowledge$/i })).toHaveCount(0);
});

test("owner can pair a TV from Barn Watch on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockTvApis(page, { signedIn: true });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-pair-tv-entry")).toBeVisible({ timeout: 20_000 });
  await page.getByTestId("barn-watch-pair-tv-entry").click();
  await expect(page.getByTestId("barn-watch-pair-tv")).toBeVisible();
  await page.getByTestId("barn-watch-pair-code").fill("K7M-4QX");
  await page.getByTestId("barn-watch-pair-name").fill("House TV");
  await page.getByTestId("barn-watch-pair-approve").click();
  await expect(page.getByText("House TV")).toBeVisible();
  await expect(page.getByTestId(`barn-watch-waiting-${pairingId}`)).toContainText("Waiting for TV");
  await page.getByTestId(`barn-watch-revoke-pairing-${pairingId}`).click();
  await expect(page.getByText("No TVs are paired to this barn.")).toBeVisible();
});

test("Pair a TV refreshes when the TV connects and when a TV is revoked", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const mock = await mockTvApis(page, { signedIn: true });
  await page.goto("/workspace/barn-watch");
  await page.getByTestId("barn-watch-pair-tv-entry").click();
  await expect(page.getByTestId("barn-watch-pair-tv")).toBeVisible();
  await page.getByTestId("barn-watch-pair-code").fill("K7M-4QX");
  await page.getByTestId("barn-watch-pair-name").fill("House TV");
  await page.getByTestId("barn-watch-pair-approve").click();
  await expect(page.getByTestId(`barn-watch-waiting-${pairingId}`)).toContainText("Waiting for TV");

  mock.pairings = [];
  mock.sessions = [
    {
      id: sessionId,
      name: "House TV",
      createdAt: "2027-01-01T20:00:00.000Z",
      lastSeenAt: "2027-01-01T20:01:00.000Z",
      expiresAt: "2027-03-02T20:00:00.000Z",
      revokedAt: null,
    },
  ];
  await expect(page.getByTestId(`barn-watch-waiting-${pairingId}`)).toHaveCount(0, { timeout: 8_000 });
  await expect(page.getByTestId(`barn-watch-revoke-${sessionId}`)).toBeVisible();

  await page.getByTestId(`barn-watch-revoke-${sessionId}`).click();
  await expect(page.getByText("No TVs are paired to this barn.")).toBeVisible();
  await expect(page.getByTestId("barn-watch-pair-tv")).toBeVisible();
});

test("phone approve shows the expired-code message after a failed pairing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockTvApis(page, { signedIn: true, failApprove: true });
  await page.goto("/workspace/barn-watch");
  await page.getByTestId("barn-watch-pair-tv-entry").click();
  await page.getByTestId("barn-watch-pair-code").fill("K7M-4QX");
  await page.getByTestId("barn-watch-pair-approve").click();
  await expect(page.getByTestId("barn-watch-pair-error")).toHaveText("That code expired, check the TV for a new one");
});

test("TV dashboard hides the mare panel when mare data is partial", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "stayblz.barnWatchTv.session",
      JSON.stringify({ paired: true, barnId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", displayName: "House TV", expiresAt: "2027-03-02T20:00:00.000Z" }),
    );
  });
  const mock = await mockTvApis(page, { partial: ["mare"], claimAfter: 1 });
  mock.approved = true;
  await page.goto("/tv/barn-watch");
  await expect(page.getByTestId("barn-watch-tv-dashboard")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("heading", { name: /Stall 1 · Foaling/ })).toBeVisible();
  await expect(page.getByTestId("barn-watch-tv-mare")).toHaveCount(0);
  await expect(page.getByText("Mare details unavailable")).toHaveCount(0);
});

test("managers and invited viewers do not see Pair a TV", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const role of ["manager", "member"] as const) {
    await mockTvApis(page, { signedIn: true, role });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByRole("heading", { name: "Barn Watch" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("barn-watch-pair-tv-entry")).toHaveCount(0);
    await expect(page.getByTestId("barn-watch-pair-tv")).toHaveCount(0);
  }
});

test("TV dashboard shows Connection lost, retrying and keeps the alarm banner", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "stayblz.barnWatchTv.session",
      JSON.stringify({ paired: true, barnId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", displayName: "House TV", expiresAt: "2027-03-02T20:00:00.000Z" }),
    );
  });
  const snapshotFail = { current: false };
  const mock = await mockTvApis(page, { alarm: true, claimAfter: 1, snapshotFail });
  mock.approved = true;
  await page.goto("/tv/barn-watch");
  await expect(page.getByTestId("barn-watch-tv-dashboard")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("barn-watch-tv-alarm")).toBeVisible();
  snapshotFail.current = true;
  await expect(page.getByTestId("barn-watch-tv-offline")).toHaveText("Connection lost, retrying", { timeout: 15_000 });
  await expect(page.getByTestId("barn-watch-tv-alarm")).toBeVisible();
  snapshotFail.current = false;
  await expect(page.getByTestId("barn-watch-tv-offline")).toHaveCount(0, { timeout: 15_000 });
});

test("TV kiosk requests a screen wake lock", async ({ page }) => {
  await page.addInitScript(() => {
    const state = { requests: 0 };
    (window as Window & { __wakeLockRequests?: number }).__wakeLockRequests = 0;
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: {
        request: async () => {
          state.requests += 1;
          (window as Window & { __wakeLockRequests?: number }).__wakeLockRequests = state.requests;
          return {
            released: false,
            release: async () => undefined,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
          };
        },
      },
    });
  });
  await mockTvApis(page);
  await page.goto("/tv/barn-watch");
  await expect(page.getByTestId("barn-watch-tv-code")).toHaveText("K7M-4QX", { timeout: 15_000 });
  await expect.poll(async () => page.evaluate(() => (window as Window & { __wakeLockRequests?: number }).__wakeLockRequests ?? 0)).toBeGreaterThan(0);
});

test("TV camera keeps the last frame after a hidden tab and shows no reconnect cover", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "stayblz.barnWatchTv.session",
      JSON.stringify({ paired: true, barnId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", displayName: "House TV", expiresAt: "2027-03-02T20:00:00.000Z" }),
    );
  });
  const mock = await mockTvApis(page, { claimAfter: 1 });
  mock.approved = true;
  await page.goto("/tv/barn-watch");
  await expect(page.getByTestId("barn-watch-tv-dashboard")).toBeVisible({ timeout: 15_000 });
  const player = page.getByTestId("barn-watch-tile-player").first();
  await expect(player).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 20_000 }).toBeGreaterThan(0.2);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(6_000);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pageshow"));
  });
  await expect(page.locator(".bw-overlay")).toHaveCount(0);
  await expect(player).toBeVisible();
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(2);
});

test("existing Stayblz TV route is unchanged", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    }
    if (path === "/api/features") return route.fulfill({ json: { workoutVideos: true } });
    if (path === "/api/tv/status") return route.fulfill({ json: { state: "off_air", title: null, startsAt: null } });
    if (path === "/api/tv/youtube") return route.fulfill({ json: { channels: [], videos: [] } });
    if (path === "/api/tv/replays") return route.fulfill({ status: 404, json: { error: "Not found" } });
    if (path === "/api/tv/rows") return route.fulfill({ json: { rows: [] } });
    return route.fulfill({ status: 404, json: { error: "Not mocked" } });
  });
  await page.goto("/tv");
  await expect(page).toHaveURL(/\/tv$/);
  await expect(page.getByTestId("barn-watch-tv-pair")).toHaveCount(0);
});
