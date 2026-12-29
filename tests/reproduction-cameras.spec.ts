import { expect, test, type Page } from "@playwright/test";
import { mockWorkspace, stableId } from "./workspace-fixture";

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const horseId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const mareId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const cameraId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const spareId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const eventId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64");

const mare = {
  id: mareId,
  memberHorseId: horseId,
  horseName: "Silver Mare",
  ownership: "stable",
  clientName: "",
  ownerHorseId: null,
  role: "broodmare",
  reproductiveStatus: "foal_watch",
  recipStatus: null,
  recipSyncDate: null,
  recipNotes: "",
  notes: "",
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-20T12:00:00.000Z",
};

const camera = {
  id: cameraId,
  mareId,
  mareName: "Silver Mare",
  collarNumber: "22",
  name: "North stall cam",
  stallLabel: "Stall 1",
  brand: "reolink",
  streamProtocol: "rtsp",
  streamUrl: "rtsp://***:***@192.168.10.21:554/h264Preview_01_main",
  snapshotUrl: null,
  hasCredentials: true,
  nightWatchEnabled: true,
  watchMode: "overnight",
  watchStartHour: 20,
  watchEndHour: 6,
  timezone: "America/Denver",
  pollIntervalSeconds: 45,
  alertSensitivity: "high",
  alertAllTeam: true,
  status: "alerting",
  consecutiveFailures: 0,
  consecutiveLyingMinutes: 0,
  lastFrameUrl: null,
  lastFrameAt: "2026-12-26T08:00:00.000Z",
  lastAiState: "active_foaling",
  lastAiConfidence: 0.96,
  lastAiSummary: "Silver Mare is down and foaling now.",
  lastAlertSentAt: "2026-12-26T08:00:00.000Z",
  lastError: null,
};

const spare = {
  ...camera,
  id: spareId,
  name: "Spare phone stall cam",
  stallLabel: "Stall 2",
  brand: "spare_phone",
  streamProtocol: "device_upload",
  streamUrl: null,
  hasCredentials: false,
  status: "watching",
  lastAiState: "calm_standing",
  lastAiSummary: "Silver Mare is standing quietly.",
};

const event = {
  id: eventId,
  cameraId,
  mareId,
  mareName: "Silver Mare",
  eventType: "active_foaling",
  severity: "critical",
  aiState: "active_foaling",
  confidence: 0.96,
  summary: "Silver Mare is down and foaling now.",
  indicators: ["water_breaking_or_sac_visible", "foal_visible"],
  frameUrl: null,
  alertDispatched: true,
  alertRecipientsNotified: 4,
  alertChannels: { push: { sent: 4 }, sms: { sent: 3 } },
  acknowledgedBy: null,
  acknowledgedAt: null,
  headingToBarn: null,
  createdAt: "2026-12-26T08:00:00.000Z",
};

async function mockCameras(page: Page, options: { schemaPending?: boolean } = {}) {
  const posted: { path: string; body: unknown }[] = [];
  let acknowledged = false;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ reproduction: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Test stable", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/inventory") {
      return json({ items: [{ id: horseId, horseName: "Silver Mare", sex: "Mare", breed: "Quarter Horse", status: "Breeding" }] });
    }
    if (path === "/api/workspace/reproduction/overview") {
      return json({ activeMares: 1, maresDueForCheckToday: 0, openSyncedRecips: 0, activeEmbryoTransfers: 0, inFoalCount: 1, foalWatchCount: 1, frozenEmbryosInStorage: 0, upcomingReminders: [] });
    }
    if (path === "/api/workspace/reproduction/mares") return json({ mares: [mare] });
    if (path === "/api/workspace/reproduction/recips") return json({ recips: [] });
    if (path === "/api/workspace/reproduction/embryo-transfers") return json({ embryoTransfers: [] });
    if (path === "/api/workspace/reproduction/reminders") return json({ reminders: [] });
    if (path === "/api/workspace/reproduction/pregnancies") return json({ pregnancies: [] });
    if (path === "/api/workspace/reproduction/cycles") return json({ cycles: [] });
    if (path === "/api/workspace/reproduction/checks") return json({ checks: [] });
    if (path === "/api/workspace/reproduction/frozen-embryos") return json({ items: [] });
    if (path === "/api/workspace/reproduction/icsi-sessions") return json({ sessions: [] });
    if (path === "/api/workspace/reproduction/cameras/recommended") {
      return json({
        cameras: [{
          id: "spare-phone-stall-cam",
          name: "Spare Phone / iPad Stall Cam",
          category: "Best Zero-Hardware Option Tonight",
          badge: "Zero Hardware",
          priceRange: "$0 if you already have an old phone or iPad",
          nightVision: "Uses the device camera",
          weatherRating: "Indoor stall only",
          why: "Use an old phone when you cannot install a barn camera tonight.",
          connectionType: "Stayblz app frame upload",
          brand: "spare_phone",
          setupSteps: ["Charge an old phone.", "Add a Spare Phone camera.", "Leave it uploading frames overnight."],
        }, {
          id: "reolink-e1-outdoor-pro",
          name: "Reolink E1 Outdoor Pro",
          category: "Best Overall Barn Camera",
          badge: "Best Overall",
          priceRange: "$90–$130",
          nightVision: "Strong IR night vision",
          weatherRating: "Outdoor rated",
          why: "Reliable night vision for overnight foaling watch.",
          connectionType: "Wi-Fi or Ethernet, RTSP",
          brand: "reolink",
          setupSteps: ["Mount the camera high in the stall.", "Turn on RTSP.", "Test the connection."],
        }],
        brands: [
          { id: "reolink", protocol: "rtsp", label: "Reolink" },
          { id: "spare_phone", protocol: "device_upload", label: "Spare phone / iPad stall cam" },
        ],
      });
    }
    if (options.schemaPending && path.startsWith("/api/workspace/reproduction/cameras") && path !== "/api/workspace/reproduction/cameras/recommended") {
      return json({ error: "Foaling camera watch is not on this database yet.", code: "schema_pending", migrationPending: true }, 503);
    }
    if (path === "/api/workspace/reproduction/cameras" && method === "GET") return json({ cameras: [camera, spare] });
    if (path === "/api/workspace/reproduction/cameras" && method === "POST") {
      posted.push({ path, body: route.request().postDataJSON() });
      return json({ camera: { ...spare, id: "99999999-9999-4999-8999-999999999999" } }, 201);
    }
    if (path === "/api/workspace/reproduction/cameras/events") {
      return json({
        events: [{
          ...event,
          acknowledgedAt: acknowledged ? "2026-12-26T08:01:00.000Z" : null,
          headingToBarn: acknowledged ? "Ada Owner" : null,
          acknowledgedBy: acknowledged ? member.id : null,
        }],
      });
    }
    if (path === `/api/workspace/reproduction/cameras/${cameraId}/frame` || path === `/api/workspace/reproduction/cameras/${spareId}/frame`) {
      return route.fulfill({ status: 200, contentType: "image/jpeg", body: jpeg });
    }
    if (path === `/api/workspace/reproduction/cameras/events/${eventId}/acknowledge`) {
      acknowledged = true;
      posted.push({ path, body: {} });
      return json({
        event: { ...event, acknowledgedAt: "2026-12-26T08:01:00.000Z", headingToBarn: "Ada Owner" },
        acknowledgedBy: member.id,
        headingToBarn: "Ada Owner",
        message: "Ada Owner is heading to the barn.",
      });
    }
    if (path === `/api/workspace/reproduction/cameras/${cameraId}/analyze-frame`) {
      posted.push({ path, body: route.request().postDataJSON() });
      return json({ cameraId, vision: { ai_state: "active_foaling", confidence: 0.96, summary: "Silver Mare is down and foaling now.", indicators: ["foal_visible"] }, event, alert: null });
    }
    if (path === `/api/workspace/reproduction/cameras/${cameraId}/test-alert`) {
      posted.push({ path, body: {} });
      return json({ ok: true, event: { ...event, eventType: "test_alert" }, recipients: [], channels: { push: { sent: 1 } } });
    }
    if (path === `/api/workspace/reproduction/cameras/${spareId}/test-connection` || path === `/api/workspace/reproduction/cameras/99999999-9999-4999-8999-999999999999/test-connection`) {
      return json({ ok: true, message: "Stayblz captured a live stall frame from this camera.", bytes: 1200, mimeType: "image/jpeg", source: "snapshot" });
    }
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    if (path === "/api/stallions/mine") return json({ stallions: [], access: { allowed: true }, writer: false });
    if (path === "/api/workspace/billing/clients") return json({ clients: [] });
    return json({});
  });
  return posted;
}

test("Foaling Watch shows the stall grid, alert banner, and heading-to-barn ack", async ({ page }) => {
  const posted = await mockCameras(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=cameras");
  await expect(page.getByRole("heading", { name: "Reproduction & foaling" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("alert").filter({ hasText: "Silver Mare may be foaling" })).toBeVisible();
  await expect(page.getByText("Collar 22").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "I'm Heading to the Barn" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Silver Mare · Collar 22" }).first()).toBeVisible();
  await expect(page.getByText("Watching").first()).toBeVisible();
  await expect(page.getByText("Active foaling").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Check Stall Now" }).first()).toBeVisible();
  await expect(page.locator(".rp-page").getByRole("button", { name: "Open", exact: true })).toHaveCount(0);
  await expect(page.locator(".rp-page").getByRole("link", { name: "Open", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "I'm Heading to the Barn" }).click();
  await expect(page.getByText("Ada Owner is heading to the barn.")).toBeVisible();
  await expect.poll(() => posted.some((item) => item.path.endsWith("/acknowledge"))).toBe(true);
});

test("staff can check a stall, send a test alert, and start recommended setup", async ({ page }) => {
  await mockCameras(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=cameras&camera=" + cameraId + "&event=" + eventId);
  await expect(page.getByRole("button", { name: "Check Stall Now" }).first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Check Stall Now" }).first().click();
  await expect(page.getByText("Silver Mare is down and foaling now.").first()).toBeVisible();
  await page.getByRole("button", { name: "Test Alert" }).first().click();
  await expect(page.getByText("Test alert sent to the barn team.")).toBeVisible();
  await page.getByRole("button", { name: "Recommended barn cameras" }).click();
  const sheet = page.getByRole("dialog", { name: "Recommended barn cameras" });
  await expect(sheet.getByText("Best Overall", { exact: true })).toBeVisible();
  await expect(sheet.getByText("Zero Hardware", { exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "Set Up This Camera" }).first().click();
  await expect(page.getByRole("dialog", { name: "Add stall camera" })).toBeVisible();
});

test("add camera wizard saves a spare phone stall cam", async ({ page }) => {
  const posted = await mockCameras(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=cameras");
  await page.getByRole("button", { name: "Add stall camera" }).click();
  const wizard = page.getByRole("dialog", { name: "Add stall camera" });
  await wizard.getByRole("button", { name: /Spare phone/ }).click();
  await wizard.getByLabel("Mare in this stall").selectOption(mareId);
  await wizard.getByLabel("Stall name").fill("Stall 2");
  await wizard.getByRole("button", { name: "Save stall camera" }).click();
  await expect(wizard.getByRole("button", { name: "Test Connection" })).toBeVisible();
  await expect.poll(() => posted.find((item) => item.path === "/api/workspace/reproduction/cameras")?.body).toMatchObject({
    brand: "spare_phone",
    mareId,
    stallLabel: "Stall 2",
    watchStartHour: 20,
    watchEndHour: 6,
    alertAllTeam: true,
  });
});

test("camera schema_pending stays on Foaling Watch and leaves other tabs alone", async ({ page }) => {
  await mockCameras(page, { schemaPending: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/reproduction?tab=cameras");
  await expect(page.getByRole("heading", { name: "Foaling camera watch is not ready yet" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/isn't ready for this barn yet/)).toBeVisible();
  await expect(page.getByText(/Apply reproduction migration|stayblz-backend|schema_pending/i)).toHaveCount(0);
  await page.getByRole("button", { name: "Frozen Embryos" }).click();
  await expect(page.getByRole("heading", { name: "ICSI & frozen embryos" })).toBeVisible();
});

test("the /reproduction camera deep link opens Foaling Watch", async ({ page }) => {
  await mockCameras(page);
  await page.goto(`/reproduction?camera=${cameraId}&event=${eventId}`);
  await expect(page).toHaveURL(/\/workspace\/reproduction\?/);
  await expect(page.getByRole("button", { name: "Foaling Watch" })).toHaveClass(/is-on/);
  await expect(page.getByRole("heading", { name: "Overnight event timeline" })).toBeVisible({ timeout: 20_000 });
});
