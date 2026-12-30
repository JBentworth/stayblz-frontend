import { expect, test, type Page } from "@playwright/test";
import { mockWorkspace, stableId } from "./workspace-fixture";

const member = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const horseId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const mare = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  memberHorseId: horseId,
  horseName: "Recip Star",
  ownership: "client",
  clientName: "Riley Client",
  ownerHorseId: null,
  role: "recip",
  reproductiveStatus: "in_foal",
  recipStatus: "pregnant",
  recipSyncDate: null,
  recipNotes: "",
  notes: "",
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-20T12:00:00.000Z",
};

async function mockDonorFoaling(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") return json({ reproduction: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Test stable", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/inventory") {
      return json({ items: [{ id: horseId, horseName: "Recip Star", sex: "Mare", breed: "Quarter Horse", status: "Breeding" }] });
    }
    if (path === "/api/workspace/reproduction/overview") {
      return json({
        activeMares: 1,
        maresDueForCheckToday: 0,
        openSyncedRecips: 1,
        activeEmbryoTransfers: 0,
        inFoalCount: 1,
        foalWatchCount: 0,
        frozenEmbryosInStorage: 0,
        upcomingReminders: [],
      });
    }
    if (path === "/api/workspace/reproduction/mares") return json({ mares: [mare] });
    if (path === "/api/workspace/reproduction/recips") return json({ recips: [mare] });
    if (path === "/api/workspace/reproduction/embryo-transfers") return json({ embryoTransfers: [] });
    if (path === "/api/workspace/reproduction/reminders") return json({ reminders: [] });
    if (path === "/api/workspace/reproduction/pregnancies") {
      return json({
        pregnancies: [{
          id: "preg-recip",
          carryingHorseId: horseId,
          donorHorseId: null,
          donorMareName: "Typed Donor",
          stallionId: null,
          stallionName: "Dash Ta Fame",
          cycleId: null,
          embryoTransferId: null,
          conceptionDate: "2026-03-03",
          transferDate: "2026-03-10",
          expectedFoalingDate: "2027-02-06",
          foalWatchStartDate: "2027-01-17",
          status: "in_foal",
          notes: "",
          createdAt: "2026-03-10T12:00:00.000Z",
          updatedAt: "2026-03-10T12:00:00.000Z",
        }],
      });
    }
    if (path === "/api/workspace/reproduction/cycles") return json({ cycles: [] });
    if (path === "/api/workspace/reproduction/checks") return json({ checks: [] });
    if (path === "/api/workspace/reproduction/shares") return json({ shares: [] });
    if (path === "/api/workspace/reproduction/icsi-sessions") return json({ sessions: [] });
    if (path === "/api/workspace/reproduction/frozen-embryos") return json({ items: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    return json({});
  });
}

test("foaling list and calendar show a typed donor mare name", async ({ page }) => {
  await mockDonorFoaling(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByText("Genetic dam Typed Donor")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("tab", { name: "Calendar" }).click();
  await page.getByRole("tab", { name: "Master Schedule" }).click();
  await expect(page.getByText("Donor mare").first()).toBeVisible();
  await expect(page.locator(".rp-schedule-card").getByText("Typed Donor")).toBeVisible();
});

test("a shared pregnancy report shows the typed donor mare name", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session" || path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "signed out" } });
    if (path === "/api/reproduction/share/public-token-abcdefghijklmnopqrstuv") {
      return route.fulfill({
        json: {
          report: {
            title: "Recip Star pregnancy report",
            reportType: "pregnancy_report",
            customNote: "",
            stableName: "Test stable",
            mare: { name: "Recip Star", breed: "Quarter Horse", color: "Bay" },
            breeding: null,
            checks: [],
            pregnancy: {
              status: "in_foal",
              stallionName: "Dash Ta Fame",
              donorMareName: "Typed Donor",
              conceptionDate: "2026-03-03",
              expectedFoalingDate: "2027-02-06",
              foalWatchStartDate: "2027-01-17",
            },
            foaling: null,
            media: [],
            expiresAt: null,
          },
        },
      });
    }
    return route.fulfill({ json: {} });
  });
  await page.goto("/repro/share/public-token-abcdefghijklmnopqrstuv");
  await expect(page.getByText("Donor mare Typed Donor")).toBeVisible({ timeout: 20_000 });
});
