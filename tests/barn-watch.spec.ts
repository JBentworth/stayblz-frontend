import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page, type Route } from "@playwright/test";

const ART = "/opt/cursor/artifacts";
const stable = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const cameraId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const fixtureDir = join(process.cwd(), "tests/fixtures/barn-watch");

const cameras = [
  {
    id: cameraId,
    name: "Foaling stall",
    status: "test",
    isTest: true,
    playbackPath: `/api/barns/${stable}/cameras/${cameraId}/hls/index.m3u8`,
  },
];

type MockOpts = {
  camerasStatus?: number;
  camerasBody?: unknown;
  hlsStatus?: number;
  alarm?: boolean;
};

async function mockBarnWatch(page: Page, opts: MockOpts = {}) {
  const tokens: string[] = [];
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    sessionStorage.setItem("stayblz.screenshot", "1");
  });
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ barnAssistant: true, reproduction: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stable, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/inventory") return json({ items: [] });
    if (path === `/api/barns/${stable}/cameras`) {
      if (opts.camerasStatus && opts.camerasStatus !== 200) return json({ error: "Not found" }, opts.camerasStatus);
      return json(opts.camerasBody ?? cameras);
    }
    if (path === `/api/barns/${stable}/watch-invites` && route.request().method() === "GET") {
      return json({
        viewers: [
          { id: "viewer-1", name: "Sam Watcher", email: "sam@example.test" },
          { id: "viewer-2", name: "Riley Night", email: "riley@example.test" },
        ],
        invites: [{ id: "invite-1", name: "Pat", email: "pat@example.test", status: "pending", link: `http://127.0.0.1:5178/barn-watch/invite/inviteTok1` }],
      });
    }
    if (path === `/api/barns/${stable}/watch-invites` && route.request().method() === "POST") {
      return json({
        id: "invite-2",
        link: `http://127.0.0.1:5178/barn-watch/invite/inviteTok2`,
        sent: { email: false, sms: false },
      });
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
      return json({ userIds: ["viewer-1", "viewer-2"] });
    }
    if (path === `/api/barns/${stable}/watch-events`) {
      return json({
        events: opts.alarm
          ? [{ id: "event-1", message: "Mare is foaling in the foaling stall", cameraName: "Foaling stall", acknowledged: false }]
          : [],
      });
    }
    if (path === `/api/barns/${stable}/watch-events/event-1/ack` && route.request().method() === "POST") {
      return json({ id: "event-1", message: "Mare is foaling in the foaling stall", acknowledged: true, acknowledgedBy: { name: "Ada Owner" } });
    }
    if (path.startsWith("/api/public/barn-watch/invites/")) {
      return json({ valid: true, barnId: stable, barnName: "Supreme Q Racing", cameraId });
    }
    if (path.startsWith("/api/barn-watch/invites/") && path.endsWith("/accept")) {
      return json({ valid: true, barnId: stable, barnName: "Supreme Q Racing", cameraId });
    }
    if (path === `/api/barns/${stable}/cameras/${cameraId}/token`) {
      const token = `tok-${tokens.length + 1}`;
      tokens.push(token);
      return json({ token, expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() });
    }
    if (path.startsWith(`/api/barns/${stable}/cameras/${cameraId}/hls/`)) {
      if (opts.hlsStatus && opts.hlsStatus !== 200) return route.fulfill({ status: opts.hlsStatus, body: "bad gateway" });
      const name = path.split("/").pop() || "index.m3u8";
      const file = join(fixtureDir, name);
      const body = readFileSync(file);
      const type = name.endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : "video/mp2t";
      return route.fulfill({ status: 200, contentType: type, body });
    }
    return json({});
  });
  return { tokens };
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

for (const width of [390, 1440] as const) {
  test(`Barn Watch player mounts with a badge at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page);
    await page.goto("/workspace/barn-watch");
    await expect(page.getByRole("heading", { name: "Barn Watch" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("link", { name: /Foaling stall/ })).toBeVisible();
    await expect(page.getByText("TEST FEED").first()).toBeVisible();
    await page.getByRole("link", { name: /Foaling stall/ }).click();
    const player = page.getByTestId("barn-watch-player");
    await expect(player).toBeVisible();
    await expect(page.locator(".bw-badge", { hasText: "TEST FEED" })).toBeVisible();
    await expect(player).toHaveJSProperty("muted", true);
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-${width}.png`, fullPage: true });
  });

  test(`Barn Watch shows the offline state on HLS 502 at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { hlsStatus: 502 });
    await page.goto(`/workspace/barn-watch/${cameraId}`);
    await expect(page.getByTestId("barn-watch-player")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Camera offline. Check the barn device.")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-offline-${width}.png`, fullPage: true });
  });
}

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
    await expect(page.getByRole("heading", { name: "Who can watch" })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator(".bw-people").getByText("Sam Watcher")).toBeVisible();
    await expect(page.getByText("pat@example.test")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Alerts" })).toBeVisible();
    await expect(page.getByText("Text, email, and phone call alerts need the barn's messaging set up.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "On-call order" })).toBeVisible();
    await expect(page.getByLabel("Phone call")).toBeVisible();
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Enter an email or a phone number.")).toBeVisible();
    await page.getByRole("textbox", { name: "Email" }).fill("new@example.test");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Text and email aren't set up for this barn. Copy the link and send it yourself.")).toBeVisible();
    await expect(page.getByLabel("Invite link")).toHaveValue(/barn-watch\/invite\/inviteTok2/);
    await page.getByRole("checkbox", { name: "Text" }).check();
    await page.getByRole("checkbox", { name: "Phone call" }).check();
    await page.getByRole("button", { name: "Down" }).first().click();
    await expect(page.locator(".bw-oncall li").first()).toContainText("Riley Night");
    await noHorizontalOverflow(page);
    await page.screenshot({ path: `${ART}/barn-watch-share-${width}.png`, fullPage: true });
  });

  test(`foaling alarm banner can be acknowledged at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await mockBarnWatch(page, { alarm: true });
    await page.goto("/workspace/barn-watch");
    await expect(page.getByRole("heading", { name: "Mare is foaling in the foaling stall" })).toBeVisible({ timeout: 20_000 });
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
        return route.fulfill({ json: { valid: true, barnId: stable, barnName: "Supreme Q Racing" } });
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

test("signed-in invite continues to the Barn Watch live view", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockBarnWatch(page);
  await page.goto("/barn-watch/invite/inviteTok1");
  await expect(page.getByRole("heading", { name: "Barn Watch" })).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/workspace\/barn-watch/);
});
