import { expect, test, type Page } from "@playwright/test";
import { mockWorkspace, stableId } from "./workspace-fixture";

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const horseId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ourHorseId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const mareId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ourMareId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const shareId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const token = "share-token-abcdefghijklmnopqrstuv";

const clientMare = {
  id: mareId,
  memberHorseId: horseId,
  horseName: "Silver Mare",
  ownership: "client",
  clientName: "Luis Gonzalez",
  billingClientId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
  ownerHorseId: null,
  role: "broodmare",
  reproductiveStatus: "in_foal",
  recipStatus: null,
  recipSyncDate: null,
  recipNotes: "",
  notes: "",
  inFoalTo: "Dash stallion",
  expectedFoalingDate: "2027-02-04",
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-20T12:00:00.000Z",
};

const ourMare = {
  ...clientMare,
  id: ourMareId,
  memberHorseId: ourHorseId,
  horseName: "Ranch Mare",
  ownership: "stable",
  clientName: "",
  billingClientId: null,
};

const pregnancy = {
  id: "99999999-9999-4999-8999-999999999999",
  carryingHorseId: horseId,
  donorHorseId: null,
  stallionId: null,
  stallionName: "Dash stallion",
  cycleId: null,
  embryoTransferId: null,
  conceptionDate: "2026-03-01",
  expectedFoalingDate: "2027-02-04",
  foalWatchStartDate: "2027-01-15",
  status: "in_foal",
  notes: "",
  createdAt: "2026-03-01T12:00:00.000Z",
  updatedAt: "2026-03-01T12:00:00.000Z",
};

const ourPregnancy = {
  ...pregnancy,
  id: "88888888-8888-4888-8888-888888888888",
  carryingHorseId: ourHorseId,
};

async function mockBarn(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ reproduction: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Supreme Q Racing", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/inventory") {
      return json({
        items: [
          { id: horseId, horseName: "Silver Mare", sex: "Mare", status: "Breeding", ownership: "client", clientName: "Luis Gonzalez" },
          { id: ourHorseId, horseName: "Ranch Mare", sex: "Mare", status: "Breeding", ownership: "stable" },
        ],
      });
    }
    if (path === "/api/workspace/reproduction/overview") {
      return json({ activeMares: 2, maresDueForCheckToday: 0, openSyncedRecips: 0, activeEmbryoTransfers: 0, inFoalCount: 2, foalWatchCount: 0, frozenEmbryosInStorage: 0, upcomingReminders: [] });
    }
    if (path === "/api/workspace/reproduction/mares") return json({ mares: [clientMare, ourMare] });
    if (path === "/api/workspace/reproduction/recips") return json({ recips: [] });
    if (path === "/api/workspace/reproduction/embryo-transfers") return json({ embryoTransfers: [] });
    if (path === "/api/workspace/reproduction/reminders") return json({ reminders: [] });
    if (path === "/api/workspace/reproduction/pregnancies") return json({ pregnancies: [pregnancy, ourPregnancy] });
    if (path === "/api/workspace/reproduction/cycles") return json({ cycles: [] });
    if (path === "/api/workspace/reproduction/checks") return json({ checks: [] });
    if (path === "/api/workspace/reproduction/frozen-embryos") return json({ items: [] });
    if (path === "/api/workspace/reproduction/icsi-sessions") return json({ sessions: [] });
    if (path === "/api/workspace/billing/clients") return json({ clients: [] });
    if (path === "/api/stallions/mine") return json({ stallions: [], access: { allowed: true }, writer: false });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    return json({});
  });
}

test("foaling tracker marks client mares and filters ownership", async ({ page }) => {
  await mockBarn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("button", { name: "Share with Client" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Client · Luis Gonzalez").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Silver Mare" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ranch Mare" })).toBeVisible();
  await page.getByRole("tab", { name: "Client Mares" }).click();
  await expect(page.getByRole("heading", { name: "Silver Mare" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ranch Mare" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Our Mares" }).click();
  await expect(page.getByRole("heading", { name: "Ranch Mare" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Silver Mare" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open", exact: true })).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("staff can share the foaling tracker with a client", async ({ page }) => {
  await mockBarn(page);
  const posted: Record<string, unknown>[] = [];
  await page.route("**/api/workspace/reproduction/client-shares**", async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname.endsWith("/lookup-members")) {
      return route.fulfill({
        json: {
          members: [{ kind: "member", id: "client-user", clientUserId: "client-user", displayName: "Luis Gonzalez", email: "luis@example.com", avatar: null }],
          billingClients: [{ kind: "billing_client", id: "bill-1", billingClientId: "bill-1", displayName: "LG Concrete", name: "LG Concrete", email: "lg@example.com" }],
          results: [
            { kind: "member", id: "client-user", clientUserId: "client-user", displayName: "Luis Gonzalez", email: "luis@example.com", avatar: null },
            { kind: "billing_client", id: "bill-1", billingClientId: "bill-1", displayName: "LG Concrete", name: "LG Concrete", email: "lg@example.com" },
          ],
        },
      });
    }
    if (method === "GET") return route.fulfill({ json: { shares: [] } });
    if (method === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      posted.push(body);
      return route.fulfill({
        status: 201,
        json: {
          share: {
            id: shareId,
            clientUserId: body.clientUserId ?? null,
            billingClientId: body.billingClientId ?? null,
            clientName: body.clientName,
            clientEmail: body.clientEmail ?? "",
            shareToken: token,
            sharePath: `/foaling-tracker/${token}`,
            active: true,
            includePhotoCheckins: true,
            includeShotReminders: true,
            includeCameraSnapshots: false,
            notifyOnFoalingAlerts: true,
            note: "",
            mares: [{ mareId, horseName: "Silver Mare", stallionName: "Dash stallion", dueDate: "2027-02-04" }],
          },
          sharePath: `/foaling-tracker/${token}`,
          noticeSent: true,
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=foaling");
  await page.getByRole("button", { name: "Share with Client" }).click();
  const sheet = page.getByRole("dialog", { name: "Share Foaling Tracker with client" });
  await expect(sheet).toBeVisible();
  await sheet.getByLabel("Find a Stayblz member or Barn Office client").fill("Luis");
  await sheet.getByRole("button", { name: /Luis Gonzalez/ }).click();
  await expect(sheet.getByLabel("Client name")).toHaveValue("Luis Gonzalez");
  await expect(sheet.getByLabel("Photo Check-ins")).toBeChecked();
  await expect(sheet.getByLabel("Shot Reminders")).toBeChecked();
  await expect(sheet.getByLabel("Camera Snapshots")).not.toBeChecked();
  await expect(sheet.getByLabel("Foaling Alert notifications")).toBeChecked();
  await expect(sheet.getByText("Silver Mare")).toBeVisible();
  await expect(sheet.getByText("Dash stallion").first()).toBeVisible();
  await expect(sheet.getByText("Due Feb 4, 2027").first()).toBeVisible();
  if (!(await sheet.getByRole("checkbox", { name: /Silver Mare/ }).isChecked())) {
    await sheet.getByRole("checkbox", { name: /Silver Mare/ }).check();
  }
  await sheet.getByRole("button", { name: "Create share" }).click();
  await expect(sheet.getByRole("button", { name: "Copy Share Link" }).first()).toBeVisible();
  await expect(sheet.getByText("1 mare")).toBeVisible();
  expect(posted[0]).toMatchObject({
    clientUserId: "client-user",
    clientName: "Luis Gonzalez",
    mareIds: [mareId],
    includePhotoCheckins: true,
    includeShotReminders: true,
    includeCameraSnapshots: false,
    notifyOnFoalingAlerts: true,
    sendInviteNotice: true,
  });
});

test("a public foaling tracker token shows the client's mares without signing in", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "signed out" } });
    if (path === `/api/reproduction/shared-foaling-tracker/token/${token}`) {
      return route.fulfill({
        json: {
          stables: [{
            stableId,
            stableName: "Supreme Q Racing",
            barnContact: { name: "Jason" },
            note: "Call the barn if the bag fills.",
            mares: [{
              mareId,
              horseName: "Silver Mare",
              status: "foal_watch",
              stallionName: "Dash stallion",
              breedDate: "2026-03-01",
              conceptionDate: "2026-03-02",
              day320Date: "2027-01-15",
              expectedFoalingDate: "2027-02-04",
              daysUntilFoaling: 9,
              recipIdentifier: "573",
              pregnancyStatus: "foal_watch",
              collarNumber: "22",
              marePhotoUrl: null,
              foalingWatchActive: true,
              reminders: [{ id: "r1", reminderType: "foal_watch", title: "10-day shot", dueAt: "2027-01-25T16:00:00.000Z", status: "pending" }],
              photoCheckins: [{ id: "c1", marePhotoUrl: null, bagPhotoUrl: null, udderStage: "Filling", bagReadiness: "Filling", checkedInAt: "2027-01-20T18:00:00.000Z", notes: "Wax starting" }],
              camera: { watchState: "watching", latestFrameUrl: null, observedAt: "2027-01-20T18:05:00.000Z" },
            }],
          }],
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/foaling-tracker/${token}`);
  await expect(page.getByRole("heading", { name: "Foaling Tracker" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Supreme Q Racing" })).toBeVisible();
  await expect(page.getByText("Call the barn if the bag fills.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Silver Mare" })).toBeVisible();
  await expect(page.getByText("Dash stallion")).toBeVisible();
  await expect(page.getByText("Collar 22")).toBeVisible();
  await expect(page.getByText("9 days")).toBeVisible();
  await expect(page.getByText("10-day shot")).toBeVisible();
  await expect(page.getByText("Wax starting")).toBeVisible();
  await expect(page.getByText("watching")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("a revoked foaling tracker token shows a friendly message", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "signed out" } });
    if (path.startsWith("/api/reproduction/shared-foaling-tracker/token/")) {
      return route.fulfill({ status: 404, json: { error: "That Foaling Tracker was not found." } });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/foaling-tracker/revoked-token-abcdefghijklmnopqrstuv");
  await expect(page.getByRole("heading", { name: "This Foaling Tracker is no longer available" })).toBeVisible({ timeout: 20_000 });
});

test("a signed-in client can open the shared foaling tracker", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    if (path === "/api/reproduction/shared-foaling-tracker") {
      return route.fulfill({
        json: {
          stables: [{
            stableId,
            stableName: "Supreme Q Racing",
            barnContact: { name: "Jason" },
            note: "",
            mares: [{ mareId, horseName: "Silver Mare", status: "in_foal", stallionName: "Dash stallion", expectedFoalingDate: "2027-02-04", daysUntilFoaling: 40, pregnancyStatus: "in_foal" }],
          }],
        },
      });
    }
    if (path === "/api/features") return route.fulfill({ json: { reproduction: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/foaling-tracker");
  await expect(page.getByRole("heading", { name: "Silver Mare" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("40 days")).toBeVisible();
});
