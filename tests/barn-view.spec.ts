import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { mockWorkspace, stableId } from "./workspace-fixture";

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const horseId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const barnHorseId = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const cameraId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const spareId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const eventId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const uploadToken = "spare-upload-token";
const stallPhoto = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
  <rect width="640" height="400" fill="#1b2a22"/>
  <rect x="40" y="40" width="560" height="250" fill="#24362c"/>
  <rect x="70" y="250" width="500" height="90" fill="#3a2a1c"/>
  <ellipse cx="320" cy="230" rx="120" ry="48" fill="#6b4a32"/>
  <circle cx="410" cy="188" r="28" fill="#6b4a32"/>
  <rect x="430" y="176" width="34" height="10" rx="4" fill="#6b4a32"/>
  <text x="48" y="372" fill="#d7efe4" font-size="22" font-family="sans-serif">Stall camera preview</text>
</svg>`);

const cameras = [
  {
    id: cameraId,
    name: "North stall",
    stallLabel: "Stall 1",
    brand: "Reolink",
    connectionType: "barn_bridge",
    status: "live",
    live: true,
    watchMode: "foaling",
    sampleIntervalSec: 45,
    customWatchPrompt: "",
    horses: [{ horseId, barnHorseId, name: "Silver Mare" }],
    unackedAlertCount: 1,
    lastFrameUrl: `/api/barn-view/cameras/${cameraId}/frame`,
    lastFrameAt: "2026-12-28T08:00:00.000Z",
  },
  {
    id: spareId,
    name: "Spare phone",
    stallLabel: "Stall 2",
    connectionType: "spare_phone",
    status: "watching",
    live: false,
    watchMode: "sick_colic",
    sampleIntervalSec: 45,
    customWatchPrompt: "",
    horses: [{ horseId, barnHorseId, name: "Silver Mare" }],
    unackedAlertCount: 0,
    lastFrameUrl: `/api/barn-view/cameras/${spareId}/frame`,
    uploadToken,
  },
  {
    id: "99999999-9999-4999-8999-999999999999",
    name: "Aisle camera",
    stallLabel: "Aisle",
    brand: "Reolink",
    connectionType: "barn_bridge",
    status: "offline",
    live: false,
    watchMode: "training",
    sampleIntervalSec: 60,
    horses: [],
    unackedAlertCount: 0,
  },
];

async function mockBarnView(page: Page, options: { barnView?: boolean; empty?: boolean } = {}) {
  const posted: { path: string; body: unknown }[] = [];
  let watchMode = "foaling";
  let acknowledged = false;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ barnView: options.barnView === false ? false : "on", reproduction: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Test stable", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/inventory") return json({ items: [{ id: barnHorseId, horseName: "Silver Mare", sex: "Mare" }] });
    if (path === "/api/barn-view/compatible-cameras") return json({ compatible: [] });
    if (path === "/api/barn-view/cameras" && method === "GET") {
      const horse = url.searchParams.get("horseId");
      const rows = options.empty ? [] : cameras.map((camera) => (camera.id === cameraId ? { ...camera, watchMode } : camera));
      return json({
        cameras: horse
          ? rows.filter((camera) => camera.horses.some((item) => item.horseId === horse || item.barnHorseId === horse))
          : rows,
      });
    }
    if (path === `/api/barn-view/cameras/${spareId}` && method === "GET") return json({ camera: cameras[1] });
    if (path === "/api/barn-view/cameras" && method === "POST") {
      posted.push({ path, body: route.request().postDataJSON() });
      return json({ camera: { ...cameras[1], id: spareId, uploadToken } }, 201);
    }
    if (path === `/api/barn-view/cameras/${cameraId}` && method === "PATCH") {
      const body = route.request().postDataJSON() as { watchMode?: string };
      posted.push({ path, body });
      if (body.watchMode) watchMode = body.watchMode;
      return json({ camera: { ...cameras[0], watchMode } });
    }
    if (path === `/api/barn-view/cameras/${cameraId}/playback-token`) {
      return json({ hls_url: "", snapshot_url: `/api/barn-view/cameras/${cameraId}/frame`, expires_at: "2026-12-28T09:00:00.000Z" });
    }
    if (path.endsWith("/frame")) return route.fulfill({ status: 200, contentType: "image/svg+xml", body: stallPhoto });
    if (path === `/api/barn-view/cameras/${cameraId}/events`) {
      return json({
        events: [{
          id: eventId,
          cameraId,
          horseName: "Silver Mare",
          summary: "Silver Mare is lying down and may be foaling.",
          lastFrameUrl: `/api/barn-view/cameras/${cameraId}/frame`,
          acknowledgedAt: acknowledged ? "2026-12-28T08:01:00.000Z" : null,
          createdAt: "2026-12-28T08:00:00.000Z",
          urgent: true,
        }],
      });
    }
    if (path === `/api/barn-view/events/${eventId}/acknowledge`) {
      acknowledged = true;
      posted.push({ path, body: {} });
      return json({ ok: true });
    }
    if (path === `/api/barn-view/cameras/${cameraId}/grants`) {
      return json({ grants: [{ id: "grant-1", email: "vet@example.com", name: "Dr. Lee", granteeRole: "vet", level: "alert" }] });
    }
    if (path === `/api/barn-view/cameras/${cameraId}/grants/grant-1` && method === "DELETE") {
      posted.push({ path, body: {} });
      return json({ ok: true });
    }
    if (path === "/api/barn-view/bridges/pair" && method === "POST") {
      posted.push({ path, body: route.request().postDataJSON() });
      return json({ pairingCode: "K7QM2X9P", discoveredCameras: [{ id: "found-1", name: "Stall 1 Reolink" }] });
    }
    if (path === "/api/barn-view/bridges") return json({ bridges: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    return json({});
  });
  return posted;
}

test("Barn View stays hidden when the flag is off", async ({ page }) => {
  await mockBarnView(page, { barnView: false });
  await page.goto("/barn-view");
  await expect(page).toHaveURL(/\/workspace/);
});

test("Barn View grid, watch mode, wizard, and camera guide", async ({ page }) => {
  const posted = await mockBarnView(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/barn-view");
  await expect(page.getByRole("heading", { name: "Barn View" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Stall 1")).toBeVisible();
  await expect(page.getByText("Foaling Watch").first()).toBeVisible();
  await expect(page.getByText("Silver Mare").first()).toBeVisible();
  await expect(page.getByText("1 alert")).toBeVisible();
  await expect(page.getByText("Latest photo").first()).toBeVisible();
  await expect(page.getByText("Training / Paddock")).toBeVisible();
  await expect(page.locator(".bv-player-note")).toHaveCount(3);
  await expect(page.getByText("Latest stall photo · refreshes on its own")).toHaveCount(3);
  const headerButtons = page.locator(".bv-head .bv-actions .bv-btn");
  await expect(headerButtons).toHaveCount(3);
  const buttonBoxes = await headerButtons.evaluateAll((buttons) =>
    buttons.map((button) => {
      const box = button.getBoundingClientRect();
      return { top: Math.round(box.top), height: Math.round(box.height) };
    }),
  );
  expect(new Set(buttonBoxes.map((box) => box.top)).size).toBe(1);
  expect(new Set(buttonBoxes.map((box) => box.height)).size).toBe(1);
  const tabbar = page.locator(".gx-tabbar");
  await expect(tabbar).toBeVisible();
  const chrome = await page.evaluate(() => {
    const bar = document.querySelector(".gx-tabbar");
    const box = bar?.getBoundingClientRect();
    return {
      position: bar ? getComputedStyle(bar).position : "",
      bottomGap: box ? Math.round(window.innerHeight - box.bottom) : 999,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  expect(chrome.position).toBe("fixed");
  expect(chrome.bottomGap).toBeGreaterThanOrEqual(0);
  expect(chrome.bottomGap).toBeLessThanOrEqual(16);
  expect(chrome.overflow).toBeLessThanOrEqual(1);
  await page.getByRole("link", { name: /Stall 1/ }).click();
  await expect(page.getByRole("heading", { name: "AI Watch Mode" })).toBeVisible();
  await expect(page.getByText("AI Watch assists monitoring and does not replace physical checks or a foaling attendant.")).toHaveCount(1);
  await expect(page.getByText("Dr. Lee · vet@example.com · Vet")).toBeVisible();
  await page.getByRole("heading", { name: "Access & sharing" }).locator("..").getByRole("button", { name: "Remove" }).click();
  await expect.poll(() => posted.some((item) => item.path === `/api/barn-view/cameras/${cameraId}/grants/grant-1`)).toBe(true);
  await page.getByRole("button", { name: /Sick \/ Colic Watch/ }).click();
  await expect.poll(() => posted.some((item) => item.path.endsWith(`/${cameraId}`) && (item.body as { watchMode?: string; sampleIntervalSec?: number }).watchMode === "sick_colic")).toBe(true);
  await page.getByRole("button", { name: "Acknowledge" }).click();
  await expect(page.getByText("Acknowledged")).toBeVisible();
  await page.getByRole("link", { name: "All cameras" }).click();
  await page.getByRole("button", { name: "Add camera" }).click();
  await expect(page.getByRole("button", { name: /Use an extra phone or iPad/ })).toBeVisible();
  await expect(page.getByText("RTSP")).toHaveCount(0);
  await expect(page.getByText("port forwarding")).toHaveCount(0);
  await page.getByRole("button", { name: /Connect a Reolink or Tapo camera/ }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Barn Box code").fill("k7qm2x9p");
  await expect(page.getByLabel("Barn Box code")).toHaveValue("K7QM2X9P");
  await page.getByRole("button", { name: "Find my camera" }).click();
  await expect.poll(() => posted.some((item) => item.path === "/api/barn-view/bridges/pair" && (item.body as { pairingCode?: string }).pairingCode === "K7QM2X9P")).toBe(true);
  await expect(page.getByRole("button", { name: "Stall 1 Reolink" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: /Use an extra phone or iPad/ }).click();
  await page.getByLabel("Stall name").fill("Stall 2");
  await page.getByRole("button", { name: "Show the phone link" }).click();
  await expect(page.getByRole("img", { name: "QR code" })).toBeVisible();
  await expect(page.getByText(new RegExp(`/barn-view/spare/${spareId}\\?t=${uploadToken}`))).toBeVisible();
  await expect.poll(() => posted.some((item) => item.path === "/api/barn-view/cameras" && (item.body as { connectionType?: string }).connectionType === "spare_phone")).toBe(true);
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Compatible Cameras" }).click();
  await expect(page.getByRole("heading", { name: "Compatible Cameras" })).toBeVisible();
  await expect(page.getByText("Do NOT buy these cameras")).toBeVisible();
  await expect(page.getByText(/Ring, Blink, Google Nest, Arlo/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Buy on Amazon" }).first()).toHaveAttribute("href", /amazon\.com\/dp\//);
  await page.getByRole("button", { name: "Connects to barn Wi-Fi" }).click();
  await expect(page.getByText("Reolink E1 Zoom")).toBeVisible();
  await expect(page.getByText("Reolink RLC-520A (2.8mm)")).toHaveCount(0);
});

test("empty Barn View still shows the compatible cameras guide", async ({ page }) => {
  await mockBarnView(page, { empty: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/barn-view");
  await expect(page.getByRole("heading", { name: "No stall cameras yet" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Compatible Cameras" })).toBeVisible();
  await expect(page.getByText("Best budget cable camera")).toBeVisible();
});

test("preview screenshots for Barn View review", async ({ page }) => {
  test.skip(!process.env.BARN_VIEW_SHOTS, "screenshots only when asked");
  await mockBarnView(page);
  mkdirSync("/opt/cursor/artifacts", { recursive: true });
  const shots: { name: string; width: number; height: number; theme: "light" | "dark"; path: string; ready: string; wizard?: boolean }[] = [
    { name: "barn-view-grid-390-light", width: 390, height: 844, theme: "light", path: "/barn-view", ready: "Barn View" },
    { name: "barn-view-grid-390-dark", width: 390, height: 844, theme: "dark", path: "/barn-view", ready: "Barn View" },
    { name: "barn-view-grid-768-light", width: 768, height: 1024, theme: "light", path: "/barn-view", ready: "Barn View" },
    { name: "barn-view-grid-1280-light", width: 1280, height: 800, theme: "light", path: "/barn-view", ready: "Barn View" },
    { name: "barn-view-grid-1280-dark", width: 1280, height: 800, theme: "dark", path: "/barn-view", ready: "Barn View" },
    { name: "barn-view-grid-1440-light", width: 1440, height: 900, theme: "light", path: "/barn-view", ready: "Barn View" },
    { name: "barn-view-watch-390-light", width: 390, height: 844, theme: "light", path: `/barn-view/cameras/${cameraId}`, ready: "AI Watch Mode" },
    { name: "barn-view-watch-1280-light", width: 1280, height: 800, theme: "light", path: `/barn-view/cameras/${cameraId}`, ready: "AI Watch Mode" },
    { name: "barn-view-guide-390-light", width: 390, height: 844, theme: "light", path: "/barn-view", ready: "Compatible Cameras" },
    { name: "barn-view-guide-1280-dark", width: 1280, height: 800, theme: "dark", path: "/barn-view", ready: "Compatible Cameras" },
    { name: "barn-view-wizard-390-light", width: 390, height: 844, theme: "light", path: "/barn-view", ready: "Barn View", wizard: true },
    { name: "barn-view-wizard-768-light", width: 768, height: 1024, theme: "light", path: "/barn-view", ready: "Barn View", wizard: true },
    { name: "barn-view-wizard-1280-light", width: 1280, height: 800, theme: "light", path: "/barn-view", ready: "Barn View", wizard: true },
    { name: "barn-view-wizard-1280-dark", width: 1280, height: 800, theme: "dark", path: "/barn-view", ready: "Barn View", wizard: true },
    { name: "barn-view-wizard-1440-light", width: 1440, height: 900, theme: "light", path: "/barn-view", ready: "Barn View", wizard: true },
  ];
  for (const shot of shots) {
    await page.addInitScript((theme) => localStorage.setItem("stayblz.theme", theme), shot.theme);
    await page.setViewportSize({ width: shot.width, height: shot.height });
    await page.goto(shot.path);
    if (shot.ready === "Compatible Cameras") await page.getByRole("button", { name: "Compatible Cameras" }).click();
    await expect(page.getByRole("heading", { name: shot.ready })).toBeVisible({ timeout: 20_000 });
    if (shot.path === "/barn-view" && shot.ready === "Barn View") {
      await expect(page.locator(".bv-player img").first()).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText("Latest stall photo · refreshes on its own").first()).toBeVisible();
    }
    if (shot.wizard) {
      await page.getByRole("button", { name: "Add camera" }).click();
      await expect(page.getByRole("dialog", { name: /How do you want to watch the stall/ })).toBeVisible();
    }
    await page.screenshot({ path: `/opt/cursor/artifacts/${shot.name}.png`, fullPage: false });
  }
});
