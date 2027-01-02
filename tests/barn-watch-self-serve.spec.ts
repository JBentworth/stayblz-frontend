import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page, type Route } from "@playwright/test";

const ART = "/opt/cursor/artifacts";
const cedar = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const wyoming = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const cedarCam = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const wyomingCam = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const pendingCam = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const discoveredWired = "55555555-5555-4555-8555-555555555555";
const discoveredBattery = "66666666-6666-4666-8666-666666666666";
const deviceId = "77777777-7777-4777-8777-777777777777";
const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const fixtureDir = join(process.cwd(), "tests/fixtures/barn-watch");

type Role = "owner" | "manager" | "member";

type MockOpts = {
  role?: Role;
  barns?: "two" | "one" | "missing";
  selfServe?: boolean;
  pending?: boolean;
};

function cameraRow(barnId: string, id: string, name: string, status: "live" | "offline" | "test" | "pending_capacity" = "live") {
  return {
    id,
    name,
    hasMain: true,
    hasSnapshot: true,
    status,
    isTest: status === "test",
    playbackPath: `/api/barns/${barnId}/cameras/${id}/hls/index.m3u8`,
    mainPlaybackPath: `/api/barns/${barnId}/cameras/${id}/hls/main/index.m3u8`,
    snapshotPath: `/api/barns/${barnId}/cameras/${id}/snapshot.jpg`,
  };
}

async function mockSelfServe(page: Page, opts: MockOpts = {}) {
  const role = opts.role ?? "owner";
  const selfServe = opts.selfServe === true;
  const barnsMode = opts.barns ?? "two";
  const cameras = new Map<string, ReturnType<typeof cameraRow>[]>([
    [cedar, [cameraRow(cedar, cedarCam, "Cedar stall"), ...(opts.pending ? [cameraRow(cedar, pendingCam, "Overflow stall", "pending_capacity")] : [])]],
    [wyoming, [cameraRow(wyoming, wyomingCam, "Wyoming stall")]],
  ]);
  const discovered = [
    {
      id: discoveredWired,
      model: "RLC-810A",
      manufacturer: "Reolink",
      needsCredentials: false,
      battery: false,
      foalWatchSuitable: true,
      added: false,
      addedCameraId: null,
    },
    {
      id: discoveredBattery,
      model: "Argus 3",
      manufacturer: "Reolink",
      needsCredentials: false,
      battery: true,
      foalWatchSuitable: false,
      added: false,
      addedCameraId: null,
    },
  ];
  const devices = [{ id: deviceId, name: "Cedar box", hwInfo: {}, pairedAt: "2027-01-01T03:00:00.000Z", lastSeenAt: "2027-01-01T03:01:00.000Z", online: true }];
  const posts: { path: string; method: string; body: unknown }[] = [];

  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    sessionStorage.setItem("stayblz.screenshot", "1");
  });

  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ barnAssistant: true, reproduction: true, barnWatch: true, barnWatchCalls: true });
    if (path === "/api/workspaces") {
      const stables =
        barnsMode === "one"
          ? [{ id: cedar, name: "Cedar Fort", role }]
          : [
              { id: cedar, name: "Cedar Fort", role },
              { id: wyoming, name: "Wyoming", role },
            ];
      return json({ stables });
    }
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/inventory") return json({ items: [] });

    if (path === "/api/me/barn-watch/barns") {
      if (barnsMode === "missing") return json({ error: "Route not found.", code: "route_not_found" }, 404);
      const listed = (barnsMode === "one" ? [cedar] : [cedar, wyoming]).map((id) => ({
        id,
        name: id === cedar ? "Cedar Fort" : "Wyoming",
        cameras: (cameras.get(id) ?? []).map((camera) => ({
          id: camera.id,
          name: camera.name,
          mode: camera.id === cedarCam ? "foaling" : "watch",
          status: camera.status,
          thumbnailPath: camera.snapshotPath,
        })),
        alerts: { active: id === cedar ? 1 : 0, recent: id === cedar ? 2 : 0 },
      }));
      return json({ barns: listed });
    }

    const barnMatch = path.match(/^\/api\/barns\/([^/]+)(\/.*)?$/);
    const barnId = barnMatch?.[1] ?? "";
    const rest = barnMatch?.[2] ?? "";
    if (barnId && (barnId === cedar || barnId === wyoming)) {
      if (rest === "/cameras" && method === "GET") return json(cameras.get(barnId) ?? []);
      if (rest === "/watch-events") return json([]);
      if (rest === "/watch-alerts/me") return json({ inApp: true, sms: true, email: true, call: true });
      if (rest === "/watch-invites") return json({ viewers: [], invites: [] });
      if (rest === "/watch-oncall") return json({ userIds: [] });
      if (rest === "/watch-training") return json({ cameras: [] });
      if (rest === "/watch-devices" && method === "GET") {
        if (role !== "owner") return json({ error: "Only this barn's owner can add cameras." }, 403);
        return json(devices);
      }
      if (rest === "/discovered-cameras" && method === "GET") {
        if (role !== "owner") return json({ error: "Only this barn's owner can add cameras." }, 403);
        return json(discovered.filter((row) => !row.added));
      }
      if (rest === "/camera-capacity") {
        if (!selfServe) return json({ error: "Route not found.", code: "route_not_found" }, 404);
        if (role !== "owner") return json({ error: "Only this barn's owner can add cameras." }, 403);
        const pending = (cameras.get(barnId) ?? []).filter((camera) => camera.status === "pending_capacity");
        return json({
          barnId,
          maxStreams: 4,
          usedStreams: 4,
          remaining: 0,
          pending: pending.map((camera) => ({ id: camera.id, name: camera.name, status: camera.status })),
          notices: pending.length
            ? [{ id: "n1", cameraId: pending[0]!.id, message: "This camera is waiting because this server is at its camera limit. Stayblz did not add capacity or change billing." }]
            : [],
        });
      }
      if (rest === "/watch-devices/pairing-code" && method === "POST") {
        if (role !== "owner") return json({ error: "Only this barn's owner can add cameras." }, 403);
        posts.push({ path, method, body: {} });
        return json({ code: "CDRFRT", expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() });
      }
      const revokeMatch = rest.match(/^\/watch-devices\/([^/]+)\/revoke$/);
      if (revokeMatch && method === "POST") {
        if (!selfServe) return json({ error: "Route not found.", code: "route_not_found" }, 404);
        if (role !== "owner") return json({ error: "Only this barn's owner can add cameras." }, 403);
        posts.push({ path, method, body: {} });
        devices.splice(0, devices.length);
        return json({ id: revokeMatch[1], revoked: true });
      }
      const addMatch = rest.match(/^\/discovered-cameras\/([^/]+)\/add$/);
      if (addMatch && method === "POST") {
        if (role !== "owner") return json({ error: "Only this barn's owner can add cameras." }, 403);
        const body = route.request().postDataJSON() as { name?: string; mode?: string };
        posts.push({ path, method, body });
        const found = discovered.find((row) => row.id === addMatch[1]);
        if (found?.battery && body.mode === "foaling") {
          return json({ error: "Battery cameras are not suitable for foal watch.", code: "barn_watch_battery_unsuitable" }, 400);
        }
        if (found) found.added = true;
        const id = `cam-${addMatch[1]!.slice(0, 8)}`;
        const status = opts.pending ? "pending_capacity" : "live";
        cameras.set(barnId, [...(cameras.get(barnId) ?? []), cameraRow(barnId, id, body.name || "Camera", status)]);
        return json({ id, name: body.name || "Camera", mode: body.mode || "watch", status }, 201);
      }
      const cameraMatch = rest.match(/^\/cameras\/([^/]+)$/);
      if (cameraMatch && method === "PATCH") {
        if (!selfServe) return json({ error: "Route not found.", code: "route_not_found" }, 404);
        if (role !== "owner") return json({ error: "Only this barn's owner can add cameras." }, 403);
        const body = route.request().postDataJSON() as { name?: string };
        posts.push({ path, method, body });
        cameras.set(
          barnId,
          (cameras.get(barnId) ?? []).map((camera) => (camera.id === cameraMatch[1] ? { ...camera, name: body.name || camera.name } : camera)),
        );
        return json({ id: cameraMatch[1], name: body.name });
      }
      if (cameraMatch && method === "DELETE") {
        if (!selfServe) return json({ error: "Route not found.", code: "route_not_found" }, 404);
        if (role !== "owner") return json({ error: "Only this barn's owner can add cameras." }, 403);
        posts.push({ path, method, body: null });
        cameras.set(
          barnId,
          (cameras.get(barnId) ?? []).filter((camera) => camera.id !== cameraMatch[1]),
        );
        return json({ id: cameraMatch[1], removed: true });
      }
      const monitoringMatch = rest.match(/^\/cameras\/([^/]+)\/monitoring$/);
      if (monitoringMatch) {
        return json({
          mode: monitoringMatch[1] === cedarCam ? "foaling" : "watch",
          sensitivity: "med",
          threshold: 0.65,
          timezone: "America/Denver",
          schedule: "always",
          zones: [],
          recipients: null,
        });
      }
      const tokenMatch = rest.match(/^\/cameras\/([^/]+)\/token$/);
      if (tokenMatch && method === "POST") {
        const id = tokenMatch[1] ?? "";
        return json({
          token: `tok-${id}`,
          expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
          playbackPath: `/api/barns/${barnId}/cameras/${id}/hls/index.m3u8?t=tok-${id}`,
        });
      }
      const hlsMatch = rest.match(/^\/cameras\/([^/]+)\/hls\//);
      if (hlsMatch) {
        const name = path.split("/").pop() || "index.m3u8";
        const file = join(fixtureDir, name === "index.m3u8" ? "master.m3u8" : name);
        const body = readFileSync(file);
        const type = name.endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : name.endsWith(".mp4") || name.endsWith(".m4s") ? "video/mp4" : "video/mp2t";
        return route.fulfill({ status: 200, contentType: type, body });
      }
      if (rest.match(/^\/cameras\/([^/]+)\/snapshot\.jpg$/)) {
        return route.fulfill({ status: 200, contentType: "image/jpeg", body: readFileSync(join(fixtureDir, "snapshot.jpg")) });
      }
    }

    if (path.startsWith("/api/barn-watch/")) return json({ error: "Route not found.", code: "route_not_found" }, 404);
    return json({});
  });

  return { posts, cameras };
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

for (const width of [390, 1440] as const) {
  test(`All barns shows Cedar Fort and Wyoming at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockSelfServe(page, { barns: "two", selfServe: true, role: "owner" });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByTestId("barn-watch-all-barns")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Cedar Fort" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Wyoming" })).toBeVisible();
    await expect(page.getByText("Cedar stall")).toBeVisible();
    await expect(page.getByText("Wyoming stall")).toBeVisible();
    await expect(page.getByText("1 active alert")).toBeVisible();
    await expect(page.getByText("0 active alerts")).toBeVisible();
    await expect(page.getByRole("button", { name: "Settings for Cedar Fort" })).toBeVisible();
    const lastTile = page.locator(".bw-all-tile").last();
    await lastTile.scrollIntoViewIfNeeded();
    const lastMeta = lastTile.locator(".bw-tile-meta");
    await expect(lastMeta.getByText("Wyoming stall")).toBeVisible();
    await expect(lastMeta.getByText("Just watch")).toBeVisible();
    await expect(lastMeta.getByText("LIVE")).toBeVisible();
    const modeBox = await lastMeta.locator(".bw-mode").boundingBox();
    const liveBox = await lastMeta.locator(".bw-badge").boundingBox();
    expect(modeBox && modeBox.width > 40 && modeBox.height >= 16).toBeTruthy();
    expect(liveBox && liveBox.width > 28 && liveBox.height >= 16).toBeTruthy();
    if (width === 390) {
      const tabbar = page.locator(".gx-tabbar");
      await expect(tabbar).toBeVisible();
      const tabBox = await tabbar.boundingBox();
      const metaBox = await lastMeta.boundingBox();
      expect(tabBox && metaBox && metaBox.y + metaBox.height <= tabBox.y - 4).toBeTruthy();
      const orb = page.locator(".ai-orb").first();
      await expect(orb).toBeVisible();
      const orbBox = await orb.boundingBox();
      expect(orbBox && liveBox && liveBox.x + liveBox.width <= orbBox.x - 2).toBeTruthy();
    }
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-all-barns-${width}.png`, fullPage: width !== 390 });

    await page.getByRole("button", { name: "Watch live" }).first().click();
    await expect(page.getByText("Live cameras for Cedar Fort.")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("link", { name: "All barns" })).toBeVisible();
    await page.getByRole("link", { name: "All barns" }).click();
    await expect(page.getByTestId("barn-watch-all-barns")).toBeVisible();
  });
}

test("All barns falls back to the single-barn view when the barns list is missing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockSelfServe(page, { barns: "missing", selfServe: false, role: "owner" });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByText("Live cameras for Cedar Fort.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("barn-watch-all-barns")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Settings for Cedar Fort" })).toHaveCount(0);
  await page.screenshot({ path: `${ART}/barn-watch-self-serve-flag-off-390.png`, fullPage: true });
});

test("one barn keeps today's single-barn view", async ({ page }) => {
  await mockSelfServe(page, { barns: "one", selfServe: true, role: "owner" });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByText("Live cameras for Cedar Fort.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("barn-watch-all-barns")).toHaveCount(0);
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible();
});

test("a phone All barns view keeps at most 2 live players and marks offscreen cameras Tap to view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 520 });
  await mockSelfServe(page, { barns: "two", selfServe: true, role: "owner" });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-all-barns")).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => page.locator('.bw-all-tile[data-live="true"]').count()).toBeLessThanOrEqual(2);
  const offscreen = page.locator('.bw-all-tile[data-offscreen="true"]');
  if ((await offscreen.count()) > 0) {
    await expect(offscreen.first().getByText("Tap to view")).toBeVisible();
  }
  await page.screenshot({ path: `${ART}/barn-watch-all-barns-phone-cap-390.png`, fullPage: true });
});

test("owner camera management renames, removes, adds, pairs, and revokes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const mock = await mockSelfServe(page, { barns: "one", selfServe: true, role: "owner", pending: true });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByRole("button", { name: "Settings for Cedar Fort" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Settings for Cedar Fort" }).click();
  const sheet = page.getByTestId("barn-watch-manage");
  await expect(sheet).toBeVisible();
  await expect(page.getByTestId("barn-watch-capacity")).toContainText("4 of 4 camera streams in use");
  await expect(page.getByTestId("barn-watch-pending-capacity")).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-manage-390.png` });

  const name = sheet.getByTestId(`barn-watch-manage-camera-${cedarCam}`).getByLabel("Camera name");
  await name.fill("North stall");
  await sheet.getByTestId(`barn-watch-manage-camera-${cedarCam}`).getByRole("button", { name: "Rename" }).click();
  await expect.poll(() => mock.posts.some((row) => row.method === "PATCH")).toBeTruthy();

  await sheet.getByTestId(`barn-watch-manage-camera-${cedarCam}`).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("alertdialog", { name: "Remove North stall?" })).toBeVisible();
  await page.getByRole("button", { name: "Remove camera" }).click();
  await expect.poll(() => mock.posts.some((row) => row.method === "DELETE")).toBeTruthy();

  const wired = sheet.getByTestId(`barn-watch-discovered-${discoveredWired}`);
  await expect(wired.getByRole("button", { name: "Just watch" })).toHaveAttribute("aria-pressed", "true");
  await wired.getByRole("button", { name: "Add", exact: true }).click();
  await expect.poll(() => mock.posts.some((row) => row.path.endsWith(`/discovered-cameras/${discoveredWired}/add`))).toBeTruthy();
  expect(mock.posts.find((row) => row.path.endsWith(`/discovered-cameras/${discoveredWired}/add`))?.body).toMatchObject({ mode: "watch" });

  const battery = sheet.getByTestId(`barn-watch-discovered-${discoveredBattery}`);
  await battery.getByRole("button", { name: "Foaling" }).click();
  await expect(battery.getByText("Battery cameras can't do foal watch.")).toBeVisible();
  await expect(battery.getByRole("button", { name: "Add", exact: true })).toBeDisabled();

  await sheet.getByRole("button", { name: "Create pairing code" }).click();
  await expect(page.getByTestId("barn-watch-manage-pair-code")).toHaveText("CDRFRT");
  await expect(page.getByTestId("barn-watch-manage-pair-expiry")).toContainText("Code expires in");
  await page.screenshot({ path: `${ART}/barn-watch-manage-pair-390.png` });

  await sheet.getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByRole("alertdialog", { name: "Revoke Cedar box?" })).toBeVisible();
  await page.getByRole("button", { name: "Revoke device" }).click();
  await expect.poll(() => mock.posts.some((row) => row.path.endsWith(`/watch-devices/${deviceId}/revoke`))).toBeTruthy();
});

test("desktop owner settings sheet stays usable", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockSelfServe(page, { barns: "one", selfServe: true, role: "owner" });
  await page.goto("/workspace/barn-watch");
  await page.getByRole("button", { name: "Settings for Cedar Fort" }).click();
  await expect(page.getByTestId("barn-watch-manage")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("barn-watch-capacity")).toBeVisible();
  await noHorizontalOverflow(page);
  await page.screenshot({ path: `${ART}/barn-watch-manage-1440.png` });
});

for (const role of ["manager", "member"] as const) {
  test(`${role} never sees owner camera management`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockSelfServe(page, { barns: "two", selfServe: true, role });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByTestId("barn-watch-all-barns")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Settings for Cedar Fort" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Settings for Wyoming" })).toHaveCount(0);
    await page.getByRole("button", { name: "Watch live" }).first().click();
    await expect(page.getByText("Live cameras for Cedar Fort.")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Settings for Cedar Fort" })).toHaveCount(0);
    if (role === "member") await expect(page.getByRole("button", { name: "Add cameras" })).toHaveCount(0);
    await page.screenshot({ path: `${ART}/barn-watch-self-serve-${role}-390.png`, fullPage: true });
  });
}

test("flag off hides owner camera management for the owner", async ({ page }) => {
  await mockSelfServe(page, { barns: "one", selfServe: false, role: "owner" });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByText("Live cameras for Cedar Fort.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Settings for Cedar Fort" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add cameras" })).toBeVisible();
});
