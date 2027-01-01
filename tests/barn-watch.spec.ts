import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page, type Route } from "@playwright/test";

const ART = "/opt/cursor/artifacts";
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const cameraId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const fixtureDir = join(process.cwd(), "tests/fixtures/barn-watch");

const viewerSam = "22222222-2222-4222-8222-222222222222";
const viewerRiley = "33333333-3333-4333-8333-333333333333";

function cameraRow(id: string, name: string, live = false) {
  return {
    id,
    name,
    hasMain: true,
    hasSnapshot: false,
    status: live ? ("live" as const) : ("test" as const),
    isTest: !live,
    playbackPath: `/api/barns/${stable}/cameras/${id}/hls/index.m3u8`,
    mainPlaybackPath: `/api/barns/${stable}/cameras/${id}/hls/main/index.m3u8`,
    snapshotPath: null,
  };
}

const cameras = [cameraRow(cameraId, "Foaling stall")];

function manyCameras(count: number) {
  return Array.from({ length: count }, (_, index) => {
    const id = index === 0 ? cameraId : `dddddddd-dddd-4ddd-8ddd-${String(index).padStart(12, "0")}`;
    return cameraRow(id, index === 0 ? "Foaling stall" : `Stall ${index + 1}`);
  });
}

type MockOpts = {
  camerasStatus?: number;
  camerasBody?: unknown;
  hlsStatus?: number;
  alarm?: boolean;
  history?: boolean;
  empty?: boolean;
  barnWatch?: boolean;
  monitoringDelay?: Promise<void>;
  monitoringControl?: { fail: boolean };
  hlsGate?: { hold: Promise<void> | null };
};

async function mockBarnWatch(page: Page, opts: MockOpts = {}) {
  const tokens: string[] = [];
  const hlsHits: { id: string; quality: string; path: string; search: string }[] = [];
  const snapshots: string[] = [];
  const monitoringPuts: unknown[] = [];
  const setup = { paired: false, added: false };
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    sessionStorage.setItem("stayblz.screenshot", "1");
  });
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ barnAssistant: true, reproduction: true, barnWatch: opts.barnWatch !== false, barnWatchCalls: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/inventory") return json({ items: [] });
    if (path === `/api/barns/${stable}/cameras`) {
      if (opts.camerasStatus && opts.camerasStatus !== 200) return json({ error: "Not found" }, opts.camerasStatus);
      return json(opts.empty ? [] : (opts.camerasBody ?? cameras));
    }
    if (path === `/api/barns/${stable}/watch-invites` && route.request().method() === "GET") {
      return json([
        {
          id: "44444444-4444-4444-8444-444444444441",
          name: "Sam Watcher",
          email: "sam@example.test",
          phone: null,
          inviteUrl: `http://127.0.0.1:5178/barn-watch/invite/inviteTokSam`,
          createdAt: "2027-01-01T03:00:00.000Z",
          acceptedAt: "2027-01-01T03:10:00.000Z",
          acceptedUserId: viewerSam,
          livePath: `/barn-watch/${stable}`,
        },
        {
          id: "44444444-4444-4444-8444-444444444442",
          name: "Riley Night",
          email: "riley@example.test",
          phone: null,
          inviteUrl: `http://127.0.0.1:5178/barn-watch/invite/inviteTokRiley`,
          createdAt: "2027-01-01T03:00:00.000Z",
          acceptedAt: "2027-01-01T03:10:00.000Z",
          acceptedUserId: viewerRiley,
          livePath: `/barn-watch/${stable}`,
        },
        {
          id: "44444444-4444-4444-8444-444444444443",
          name: "Pat",
          email: "pat@example.test",
          phone: null,
          inviteUrl: `http://127.0.0.1:5178/barn-watch/invite/inviteTok1`,
          createdAt: "2027-01-01T03:00:00.000Z",
          acceptedAt: null,
          acceptedUserId: null,
          livePath: `/barn-watch/${stable}`,
        },
      ]);
    }
    if (path === `/api/barns/${stable}/watch-invites` && route.request().method() === "POST") {
      return json({
        id: "44444444-4444-4444-8444-444444444444",
        email: "new@example.test",
        phone: null,
        name: null,
        inviteUrl: `http://127.0.0.1:5178/barn-watch/invite/inviteTok2`,
        createdAt: "2027-01-01T03:20:00.000Z",
        acceptedAt: null,
        acceptedUserId: null,
        livePath: `/barn-watch/${stable}`,
        delivered: false,
        emailSent: false,
        smsSent: false,
        copyableLink: `http://127.0.0.1:5178/barn-watch/invite/inviteTok2`,
      }, 201);
    }
    if (path.startsWith(`/api/barns/${stable}/watch-invites/`) && route.request().method() === "DELETE") {
      return json({ ok: true });
    }
    if (path === `/api/barns/${stable}/watch-alerts/me`) {
      if (route.request().method() === "PUT") return json(route.request().postDataJSON());
      return json({ inApp: true, sms: false, email: false, call: false });
    }
    if (path === `/api/barns/${stable}/watch-oncall`) {
      if (route.request().method() === "PUT") return json(route.request().postDataJSON());
      return json({ userIds: [viewerSam, viewerRiley] });
    }
    if (path === `/api/barns/${stable}/watch-events`) {
      const activeOnly = url.searchParams.get("active") === "1";
      const rows = opts.alarm
        ? [{
            id: "event-1",
            cameraId,
            cameraName: "Foaling stall",
            type: "foaling",
            severity: "high",
            createdAt: "2027-01-01T08:00:00.000Z",
          }]
        : opts.history
          ? [{
              id: "event-1",
              cameraId,
              cameraName: "Foaling stall",
              type: "restless",
              severity: "warning",
              createdAt: "2027-01-01T13:12:00.000Z",
              at: "2027-01-01T13:12:00.000Z",
              timezone: "America/Denver",
              hasSnapshot: true,
              snapshotPath: `/api/barns/${stable}/watch-events/event-1/snapshot.jpg`,
              snapshotUrl: `/api/barns/${stable}/watch-events/event-1/snapshot.jpg`,
            }]
          : [];
      return json(activeOnly ? rows.filter((row) => !("acknowledgedBy" in row)) : rows);
    }
    if (path === `/api/barns/${stable}/watch-events/event-1/snapshot.jpg`) {
      return route.fulfill({ status: 200, contentType: "image/jpeg", body: readFileSync(join(fixtureDir, "snapshot.jpg")) });
    }
    if (path === `/api/barns/${stable}/watch-training`) {
      return json({
        barnId: stable,
        cameras: [{
          cameraId,
          cameraName: "Foaling stall",
          timezone: "America/Denver",
          learned: "Less sensitive to restlessness 6:00 AM-6:30 AM on Foaling stall (chores).",
          resetAt: null,
        }],
      });
    }
    if (path === `/api/barns/${stable}/cameras/${cameraId}/training/reset` && route.request().method() === "POST") {
      return json({ cameraId, resetAt: "2027-01-01T14:00:00.000Z", learned: "No training changes on Foaling stall yet." });
    }
    if (path === `/api/barns/${stable}/watch-events/event-1/feedback` && route.request().method() === "POST") {
      const body = route.request().postDataJSON() as { label?: string; reason?: string };
      return json({
        eventId: "event-1",
        label: body.label ?? "real",
        reason: body.reason ?? null,
        note: null,
        cameraId,
        learned: "Less sensitive to restlessness 6:00 AM-6:30 AM on Foaling stall (chores).",
      });
    }
    if (path === `/api/barns/${stable}/watch-devices/pairing-code` && route.request().method() === "POST") {
      setup.paired = true;
      return json({ code: "AB12CD", expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() });
    }
    if (path === `/api/barns/${stable}/watch-devices`) {
      return json(setup.paired ? [{ id: "box-1", name: "Barn box", hwInfo: {}, pairedAt: "2027-01-01T03:00:00.000Z", lastSeenAt: "2027-01-01T03:01:00.000Z", online: true }] : []);
    }
    if (path === `/api/barns/${stable}/discovered-cameras`) {
      return json(setup.added ? [] : [{ id: "55555555-5555-4555-8555-555555555555", ip: "10.0.0.8", mac: "aa:bb:cc:dd:ee:ff", model: "New stall cam", manufacturer: "Reolink", rtspOk: true, onvifOk: true, needsCredentials: true, added: false, addedCameraId: null, seenAt: "2027-01-01T03:00:00.000Z" }]);
    }
    if (path === `/api/barns/${stable}/discovered-cameras/55555555-5555-4555-8555-555555555555/add` && route.request().method() === "POST") {
      setup.added = true;
      return json({ ok: true });
    }
    const monitoringMatch = path.match(new RegExp(`^/api/barns/${stable}/cameras/([^/]+)/monitoring$`));
    if (monitoringMatch) {
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON();
        monitoringPuts.push(body);
        return json(body);
      }
      if (opts.monitoringDelay) await opts.monitoringDelay;
      if (opts.monitoringControl?.fail) return json({ error: "Camera settings could not be loaded." }, 500);
      return json({
        mode: monitoringMatch[1] === cameraId ? "foaling" : "watch",
        sensitivity: monitoringMatch[1] === cameraId ? "high" : "med",
        threshold: 0.65,
        timezone: "America/Denver",
        schedule: "always",
        zones: [],
        recipients: null,
      });
    }
    if (path === `/api/barns/${stable}/watch-events/event-1/ack` && route.request().method() === "POST") {
      return json({ acknowledged: true, eventId: "event-1", via: "app", already: false });
    }
    if (path.startsWith("/api/public/barn-watch/invites/")) {
      return json({ barnName: "Supreme Q Racing", inviterName: "Ada Owner", status: "pending" });
    }
    if (path.startsWith("/api/barns/watch-invites/") && path.endsWith("/accept")) {
      return json({ barnId: stable, livePath: `/barn-watch/${stable}`, access: "viewer" });
    }
    const tokenMatch = path.match(new RegExp(`^/api/barns/${stable}/cameras/([^/]+)/token$`));
    if (tokenMatch) {
      const token = `tok-${tokens.length + 1}`;
      tokens.push(token);
      const id = tokenMatch[1] ?? cameraId;
      return json({
        token,
        expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
        playbackPath: `/api/barns/${stable}/cameras/${id}/hls/index.m3u8?t=${token}`,
      });
    }
    const hlsMatch = path.match(new RegExp(`^/api/barns/${stable}/cameras/([^/]+)/hls/`));
    if (hlsMatch) {
      hlsHits.push({ id: hlsMatch[1] ?? "", quality: path.includes("/hls/main/") ? "main" : "sub", path, search: url.search });
      if (opts.hlsGate?.hold) await opts.hlsGate.hold;
      if (opts.hlsStatus && opts.hlsStatus !== 200) return route.fulfill({ status: opts.hlsStatus, body: "bad gateway" });
      const name = path.split("/").pop() || "index.m3u8";
      const file = join(fixtureDir, name === "index.m3u8" ? "master.m3u8" : name);
      const body = readFileSync(file);
      const type = name.endsWith(".m3u8")
        ? "application/vnd.apple.mpegurl"
        : name.endsWith(".mp4") || name.endsWith(".m4s")
          ? "video/mp4"
          : "video/mp2t";
      return route.fulfill({ status: 200, contentType: type, body });
    }
    if (path.match(new RegExp(`^/api/barns/${stable}/cameras/([^/]+)/snapshot\\.jpg$`))) {
      snapshots.push(path);
      return route.fulfill({ status: 200, contentType: "image/jpeg", body: readFileSync(join(fixtureDir, "snapshot.jpg")) });
    }
    return json({});
  });
  return { tokens, hlsHits, snapshots, monitoringPuts };
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function inViewport(page: Page, locator: ReturnType<Page["locator"]>) {
  const box = await locator.boundingBox();
  const viewport = page.viewportSize();
  expect(box).toBeTruthy();
  expect(viewport).toBeTruthy();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual((viewport?.height ?? 0) + 1);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual((viewport?.width ?? 0) + 1);
}

async function assertSheetScroll(page: Page, sheet: ReturnType<Page["getByTestId"]>, last: ReturnType<Page["locator"]>) {
  const close = sheet.getByRole("button", { name: "Close", exact: true });
  await expect(close).toBeVisible();
  await inViewport(page, close);
  const body = sheet.getByTestId("barn-watch-sheet-body");
  await body.evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  await expect(close).toBeVisible();
  await inViewport(page, close);
  await expect(last).toBeVisible();
  await inViewport(page, last);
  await expect(last).toBeEnabled();
}

for (const width of [390, 1440] as const) {
  test(`Barn Watch player mounts with a badge at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const mock = await mockBarnWatch(page);
    await page.goto("/workspace/barn-watch");
    await expect(page.getByRole("heading", { name: "Barn Watch" })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".bw-tile-open").filter({ hasText: "Foaling stall" })).toBeVisible();
    await expect(page.getByText("TEST FEED").first()).toBeVisible();
    await page.locator(".bw-tile-open").filter({ hasText: "Foaling stall" }).click();
    const player = page.getByTestId("barn-watch-player");
    await expect(player).toBeVisible();
    await expect.poll(() => mock.hlsHits.some((hit) => hit.path.endsWith("/index.m3u8"))).toBeTruthy();
    await expect.poll(() => mock.hlsHits.some((hit) => hit.path.endsWith("/hls/stream.m3u8") || hit.path.endsWith("/hls/main/stream.m3u8"))).toBeTruthy();
    expect(mock.hlsHits.every((hit) => hit.path.startsWith(`/api/barns/${stable}/cameras/`))).toBeTruthy();
    await expect(page.getByTestId("barn-watch-fullscreen").locator(".bw-badge", { hasText: "TEST FEED" })).toBeVisible();
    await expect(player).toHaveJSProperty("muted", true);
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-${width}.png`, fullPage: true });
  });

  test(`Barn Watch fMP4 playback advances currentTime at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const mock = await mockBarnWatch(page);
    await page.goto(`/workspace/barn-watch/${cameraId}`);
    const player = page.getByTestId("barn-watch-player");
    await expect(player).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => mock.hlsHits.some((hit) => hit.path.endsWith("/index.m3u8"))).toBeTruthy();
    await expect.poll(() => mock.hlsHits.some((hit) => hit.path.endsWith("/init.mp4") || hit.path.endsWith(".m4s"))).toBeTruthy();
    expect(mock.hlsHits.every((hit) => hit.search.includes("t="))).toBeTruthy();
    await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 15_000 }).toBeGreaterThan(0.2);
    await expect(page.getByText("Connecting to the camera…")).toHaveCount(0);
  });

  test(`Barn Watch reconnects on HLS 502 at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { hlsStatus: 502 });
    await page.goto(`/workspace/barn-watch/${cameraId}`);
    await expect(page.getByTestId("barn-watch-player")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Reconnecting…")).toBeVisible({ timeout: 25_000 });
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-offline-${width}.png`, fullPage: true });
  });
}

test("Barn Watch stays hidden when the feature flag is off", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockBarnWatch(page, { barnWatch: false });
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Barn office" })).toBeVisible({ timeout: 20_000 });
  await expect(nav.getByRole("link", { name: "Barn Watch" })).toHaveCount(0);
  await page.goto("/workspace/barn-watch");
  await expect(page.getByText("Barn Watch isn't available for this barn.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("barn-watch-grid")).toHaveCount(0);
});

test("Barn Watch stays hidden when the cameras endpoint is off", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockBarnWatch(page, { camerasStatus: 404 });
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Barn office" })).toBeVisible({ timeout: 20_000 });
  await expect(nav.getByRole("link", { name: "Barn Watch" })).toHaveCount(0);
});

test("Barn Watch nav appears when cameras return 200", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockBarnWatch(page);
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Barn Watch" })).toBeVisible({ timeout: 20_000 });
});

for (const width of [390, 1440] as const) {
  test(`Who can watch and Alerts render at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page);
    await page.goto("/workspace/barn-watch");
    await expect(page.getByRole("tab", { name: "Cameras" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("tab", { name: "Alerts" }).click();
    await expect(page.getByRole("heading", { name: "Alerts" })).toBeVisible();
    await expect(page.getByText("Text, email, and phone call alerts need the barn's messaging set up.")).toBeVisible();
    await expect(page.getByLabel("Phone call")).toBeVisible();
    await page.getByRole("tab", { name: "People" }).click();
    await expect(page.getByRole("heading", { name: "Who can watch" })).toBeVisible();
    await expect(page.locator(".bw-people").getByText("Sam Watcher")).toBeVisible();
    await expect(page.getByText("pat@example.test")).toBeVisible();
    await expect(page.getByRole("heading", { name: "On-call order" })).toBeVisible();
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Enter an email or a phone number.")).toBeVisible();
    await page.getByRole("textbox", { name: "Email" }).fill("new@example.test");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Text and email aren't set up for this barn. Copy the link and send it yourself.")).toBeVisible();
    await expect(page.getByLabel("Invite link")).toHaveValue(/barn-watch\/invite\/inviteTok2/);
    await page.getByRole("tab", { name: "Alerts" }).click();
    await page.getByRole("checkbox", { name: "Text" }).check();
    await page.getByRole("checkbox", { name: "Phone call" }).check();
    await page.getByRole("tab", { name: "People" }).click();
    await page.getByRole("button", { name: "Down" }).first().click();
    await expect(page.locator(".bw-oncall li").first()).toContainText("Riley Night");
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-share-${width}.png`, fullPage: true });
  });

  test(`foaling alarm banner can be acknowledged at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { alarm: true });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByRole("heading", { name: "Foaling alarm in Foaling stall" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: "I've got it" })).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-alarm-${width}.png`, fullPage: true });
    await page.getByRole("button", { name: "I've got it" }).click();
    await expect(page.getByText("Ada Owner has it.")).toBeVisible();
    await noHorizontalOverflow(page);
  });

  test(`Barn Watch invite landing asks signed-out visitors to join at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.route("**/api/**", async (route: Route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "signed out" } });
      if (path.startsWith("/api/public/barn-watch/invites/")) {
        return route.fulfill({ json: { barnName: "Supreme Q Racing", inviterName: "Ada Owner", status: "pending" } });
      }
      return route.fulfill({ json: {} });
    });
    await page.goto("/barn-watch/invite/inviteTok1");
    await expect(page.getByRole("heading", { name: "You've been invited to watch Supreme Q Racing live on Stayblz" })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", /\/signup\?returnTo=/);
    await expect(page.getByRole("link", { name: "Log in" })).toHaveAttribute("href", /\/login\?returnTo=/);
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-invite-${width}.png`, fullPage: true });
  });
}

for (const width of [390, 1440] as const) {
  test(`Barn Watch grid of 12 cameras streams only visible tiles at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const rows = manyCameras(12);
    const mock = await mockBarnWatch(page, { camerasBody: rows });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "4", exact: true }).click();
    await expect(page.getByTestId("barn-watch-grid")).toHaveAttribute("data-layout", "4");
    await expect(page.locator(".bw-tile")).toHaveCount(4);
    await expect(page.locator(".bw-tile-open").filter({ hasText: "Foaling stall" })).toBeVisible();
    await expect.poll(() => page.locator('.bw-tile[data-live="true"]').count()).toBeGreaterThan(0);
    expect(await page.locator('.bw-tile[data-live="true"]').count()).toBeLessThanOrEqual(4);
    expect(await page.locator(".bw-tile").count()).toBeLessThan(rows.length);
    expect(mock.hlsHits.some((hit) => hit.quality === "sub")).toBeTruthy();
    expect(mock.hlsHits.every((hit) => hit.quality === "sub")).toBeTruthy();
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-grid-${width}.png`, fullPage: true });

    await page.locator(".bw-tile-open").filter({ hasText: "Foaling stall" }).click();
    await expect(page.getByTestId("barn-watch-fullscreen")).toBeVisible();
    await expect(page.getByTestId("barn-watch-player")).toBeVisible();
    await expect.poll(() => mock.hlsHits.some((hit) => hit.quality === "main")).toBeTruthy();
    await page.getByRole("button", { name: "Next camera" }).click();
    await expect(page.getByTestId("barn-watch-fullscreen").getByRole("heading", { name: "Stall 2" }).first()).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-full-${width}.png` });
    const fullSettings = page.getByTestId("barn-watch-fullscreen").getByRole("button", { name: "Settings for Stall 2" });
    await expect(fullSettings).toBeVisible();
    await expect(fullSettings).toHaveAttribute("title", "Settings");
    await page.getByRole("button", { name: "All cameras" }).click();
    await expect(page.getByTestId("barn-watch-grid")).toBeVisible();

    await page.getByRole("button", { name: "Thumbnails" }).click();
    await expect(page.locator(".bw-tile .bw-preview").filter({ hasText: "No snapshot" }).first()).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-thumbs-${width}.png`, fullPage: true });
  });
}

for (const width of [390, 1440] as const) {
  test(`camera monitoring settings and alert history work at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { history: true });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".bw-mode.is-foaling")).toHaveText("Foaling");
    const tileSettings = page.getByRole("button", { name: "Settings for Foaling stall" });
    await expect(tileSettings).toBeVisible();
    await expect(tileSettings).toHaveAttribute("title", "Settings");
    await tileSettings.click();
    await expect(page.getByTestId("barn-watch-settings")).toBeVisible();
    const settings = page.getByTestId("barn-watch-settings");
    await expect(settings.getByRole("button", { name: /Just watch/ })).toBeVisible();
    await expect(settings.getByRole("button", { name: /Foaling/ })).toBeVisible();
    await expect(settings.getByRole("button", { name: /Security/ })).toBeVisible();
    await expect(settings.getByRole("button", { name: /Vet high alert/ })).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-settings-top-${width}.png` });
    await settings.getByRole("button", { name: /Security/ }).click();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByTestId("barn-watch-settings")).toHaveCount(0);
    await expect(page.locator(".bw-mode.is-security")).toHaveText("Security");

    await page.getByRole("button", { name: "History" }).click();
    await expect(page.getByTestId("barn-watch-history")).toBeVisible();
    await expect(page.getByText("Only repeated barn-chore false alarms")).toBeVisible();
    await expect(page.getByText("What Barn Watch learned")).toBeVisible();
    await expect(page.getByText("Jan 1, 6:12 AM")).toBeVisible();
    await expect(page.getByText("Warning")).toBeVisible();
    await expect(page.getByRole("img", { name: /Snapshot for/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Real" })).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-history-${width}.png` });
    await page.getByRole("button", { name: "False alarm" }).click();
    await expect(page.getByRole("button", { name: "Barn chores / turnout / walker" })).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-alert-card-${width}.png` });
    await page.getByRole("button", { name: "Barn chores / turnout / walker" }).click();
    await expect(page.getByText("Marked false alarm")).toBeVisible();
    await noHorizontalOverflow(page);
  });
}

for (const width of [390, 1440] as const) {
  test(`Set up Barn Watch walks through gear, plug-in, pair, and add at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { empty: true });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByTestId("barn-watch-setup")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Get the gear" })).toBeVisible();
    await expect(page.locator('a[href*="amazon.com/dp/B07K74GWX5"]')).toBeVisible();
    await expect(page.getByTestId("barn-watch-kit-box")).toBeVisible();
    await expect(page.getByTestId("barn-watch-kit-box").getByText("Barn box", { exact: true })).toBeVisible();
    await expect(page.getByTestId("barn-watch-kit-box").getByRole("heading", { name: /Beelink/ })).toBeVisible();
    await expect(page.getByTestId("barn-watch-kit-total")).toBeVisible();
    await expect(page.getByText("Prices as of Dec 31, 2026, may change").first()).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-setup-gear-${width}.png` });
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByTestId("barn-watch-setup-plug")).toBeVisible();
    await expect(page.getByText("Plug each camera into the PoE switch.")).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-setup-plug-${width}.png` });
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("button", { name: "Get code" }).click();
    await expect(page.getByTestId("barn-watch-pair-code")).toHaveText("AB12CD");
    await expect(page.getByText(/Code expires in \d+:\d{2}/)).toBeVisible();
    await expect(page.getByText("Barn box online")).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: `${ART}/barn-watch-setup-pair-${width}.png` });
    await page.getByRole("button", { name: "Next" }).click();
    await expect(page.getByTestId("barn-watch-setup-add")).toBeVisible();
    await page.getByLabel("Camera password").fill("secret");
    await page.screenshot({ path: `${ART}/barn-watch-setup-add-${width}.png` });
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText("No new cameras found yet. You can finish and add them later.")).toBeVisible();
    await noHorizontalOverflow(page);
  });
}

for (const width of [390, 1440] as const) {
  test(`Barn Watch sheets scroll and keep close in view at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { history: true });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });

    await page.getByRole("button", { name: "Settings for Foaling stall" }).click();
    const settings = page.getByTestId("barn-watch-settings");
    await expect(settings).toBeVisible();
    await page.screenshot({ path: `${ART}/barn-watch-settings-top-${width}.png` });
    const zone = settings.getByTestId("barn-watch-zone-editor");
    await zone.scrollIntoViewIfNeeded();
    const box = await zone.boundingBox();
    expect(box).toBeTruthy();
    for (const [dx, dy] of [
      [0.2, 0.2],
      [0.8, 0.2],
      [0.5, 0.8],
    ] as const) {
      await page.mouse.click(box!.x + box!.width * dx, box!.y + box!.height * dy);
    }
    const saveZone = settings.getByRole("button", { name: "Save zone" });
    await assertSheetScroll(page, settings, saveZone);
    await page.screenshot({ path: `${ART}/barn-watch-settings-bottom-${width}.png` });
    await saveZone.click();
    await settings.getByRole("button", { name: "Close", exact: true }).click();
    await expect(settings).toHaveCount(0);

    await page.getByRole("button", { name: "History" }).click();
    const history = page.getByTestId("barn-watch-history");
    await expect(history).toBeVisible();
    await assertSheetScroll(page, history, history.getByRole("button", { name: "False alarm" }));
    await history.getByRole("button", { name: "Close", exact: true }).click();
    await expect(history).toHaveCount(0);

    await page.locator(".bw-tile-open").filter({ hasText: "Foaling stall" }).click();
    const full = page.getByTestId("barn-watch-fullscreen");
    await expect(full).toBeVisible();
    await assertSheetScroll(page, full, full.getByRole("button", { name: "Next camera" }));
    await full.getByRole("button", { name: "Close", exact: true }).click();
    await expect(full).toHaveCount(0);
    await noHorizontalOverflow(page);
  });

  test(`setup wizard sheet keeps Next and Add in view at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { empty: true });
    await page.goto("/workspace/barn-watch");
    const setup = page.getByTestId("barn-watch-setup");
    await expect(setup).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Who can watch" })).toHaveCount(0);
    await expect(setup.getByTestId("barn-watch-kit-box")).toBeVisible();
    await assertSheetScroll(page, setup, setup.getByRole("button", { name: "Next" }));
    await setup.getByRole("button", { name: "Next" }).click();
    await expect(page.getByTestId("barn-watch-setup-plug")).toBeVisible();
    await assertSheetScroll(page, setup, setup.getByRole("button", { name: "Next" }));
    await setup.getByRole("button", { name: "Next" }).click();
    await setup.getByRole("button", { name: "Get code" }).click();
    await expect(page.getByText("Barn box online")).toBeVisible({ timeout: 10_000 });
    await assertSheetScroll(page, setup, setup.getByRole("button", { name: "Next" }));
    await setup.getByRole("button", { name: "Next" }).click();
    await expect(page.getByTestId("barn-watch-setup-add")).toBeVisible();
    await page.getByLabel("Camera password").fill("secret");
    await assertSheetScroll(page, setup, setup.getByRole("button", { name: "Add", exact: true }));
    await setup.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText("No new cameras found yet. You can finish and add them later.")).toBeVisible();
    await assertSheetScroll(page, setup, setup.getByRole("button", { name: "Done" }));
    await setup.getByRole("button", { name: "Close", exact: true }).click();
    await expect(setup).toHaveCount(0);
    await noHorizontalOverflow(page);
  });
}

test("camera cards and settings wait for saved monitoring and never write defaults on load", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  let release!: () => void;
  const monitoringDelay = new Promise<void>((resolve) => {
    release = resolve;
  });
  const mock = await mockBarnWatch(page, { monitoringDelay });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".bw-mode.is-loading")).toHaveText("Loading…");
  await expect(page.locator(".bw-mode.is-watch")).toHaveCount(0);
  await expect(page.locator(".bw-mode.is-foaling")).toHaveCount(0);
  await expect(page.getByText("Just watch")).toHaveCount(0);
  await page.screenshot({ path: `${ART}/barn-watch-settings-loading-card.png`, fullPage: true });

  await page.getByRole("button", { name: "Settings for Foaling stall" }).click();
  const settings = page.getByTestId("barn-watch-settings");
  await expect(settings).toBeVisible();
  await expect(settings.getByRole("status", { name: "Loading settings…" })).toBeVisible();
  await expect(settings.getByRole("button", { name: /Just watch/ })).toHaveCount(0);
  await expect(settings.getByText("Medium")).toHaveCount(0);
  await expect(settings.getByRole("button", { name: "Save settings" })).toBeDisabled();
  expect(mock.monitoringPuts).toEqual([]);
  await page.screenshot({ path: `${ART}/barn-watch-settings-loading-dialog.png` });

  release();
  await expect(page.locator(".bw-mode.is-foaling")).toHaveText("Foaling");
  await expect(settings.getByRole("button", { name: /Foaling/ })).toHaveAttribute("aria-pressed", "true");
  await expect(settings.getByText("High", { exact: true })).toBeVisible();
  await expect(settings.getByRole("button", { name: "Save settings" })).toBeEnabled();
  await settings.getByRole("button", { name: "Close", exact: true }).click();
  await expect(settings).toHaveCount(0);
  expect(mock.monitoringPuts).toEqual([]);
});

test("failed camera monitoring load shows retry and never falls back to defaults", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const monitoringControl = { fail: true };
  const mock = await mockBarnWatch(page, { monitoringControl });
  await page.goto("/workspace/barn-watch");
  await expect(page.getByTestId("barn-watch-grid")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".bw-mode.is-error")).toHaveText("Couldn't load");
  await expect(page.locator(".bw-mode.is-watch")).toHaveCount(0);
  await expect(page.getByText("Just watch")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.screenshot({ path: `${ART}/barn-watch-settings-error-card.png`, fullPage: true });

  await page.getByRole("button", { name: "Settings for Foaling stall" }).click();
  const settings = page.getByTestId("barn-watch-settings");
  await expect(settings.getByRole("alert")).toBeVisible();
  await expect(settings.getByRole("button", { name: /Just watch/ })).toHaveCount(0);
  await expect(settings.getByText("Medium")).toHaveCount(0);
  await expect(settings.getByRole("button", { name: "Save settings" })).toBeDisabled();
  expect(mock.monitoringPuts).toEqual([]);
  await page.screenshot({ path: `${ART}/barn-watch-settings-error-dialog.png` });

  monitoringControl.fail = false;
  await settings.getByRole("button", { name: "Try again" }).click();
  await expect(settings.getByRole("button", { name: /Foaling/ })).toHaveAttribute("aria-pressed", "true");
  await expect(settings.getByText("High", { exact: true })).toBeVisible();
  await expect(settings.getByRole("button", { name: "Save settings" })).toBeEnabled();
  await settings.getByRole("button", { name: "Close", exact: true }).click();

  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".bw-mode.is-foaling")).toHaveText("Foaling");
  expect(mock.monitoringPuts).toEqual([]);
});

test("a stalled live feed reuses its token, recovers, and hides LIVE while frozen", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const gate = { hold: null as Promise<void> | null };
  const mock = await mockBarnWatch(page, {
    camerasBody: [cameraRow(cameraId, "Foaling stall", true)],
    hlsGate: gate,
  });
  await page.goto(`/workspace/barn-watch/${cameraId}`);
  const player = page.getByTestId("barn-watch-player");
  const badge = page.getByTestId("barn-watch-player-badge");
  await expect(player).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 20_000 }).toBeGreaterThan(0.2);
  await expect(badge).toHaveText("LIVE", { timeout: 10_000 });
  await page.screenshot({ path: `${ART}/barn-watch-live-badge.png` });
  const tokensBeforeStall = mock.tokens.length;
  expect(tokensBeforeStall).toBeGreaterThan(0);

  let releaseHold!: () => void;
  gate.hold = new Promise<void>((resolve) => {
    releaseHold = resolve;
  });
  await expect(badge).not.toHaveText("LIVE", { timeout: 20_000 });
  await expect(page.getByText("Reconnecting…").first()).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: `${ART}/barn-watch-stalled-reconnecting.png` });
  expect(mock.tokens.length).toBe(tokensBeforeStall);

  releaseHold();
  gate.hold = null;
  await expect.poll(async () => player.evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 30_000 }).toBeGreaterThan(0.2);
  await expect(badge).toHaveText("LIVE", { timeout: 25_000 });
  expect(mock.tokens.length).toBe(tokensBeforeStall);
  await expect(page.getByText("Connecting to the camera…")).toHaveCount(0);
  await page.screenshot({ path: `${ART}/barn-watch-stall-recovered.png` });
});

test("signed-in invite continues to the Barn Watch live view", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockBarnWatch(page);
  await page.goto("/barn-watch/invite/inviteTok1");
  await expect(page.getByRole("heading", { name: "Barn Watch" })).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(new RegExp(`/workspace/barn-watch\\?barn=${stable}`));
});
