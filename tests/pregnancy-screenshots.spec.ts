import { expect, test, type Page } from "@playwright/test";
import { mockWorkspace, stableId } from "./workspace-fixture";

const horseId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const mare = {
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  memberHorseId: horseId,
  horseName: "Bakers Kait",
  ownership: "client",
  clientName: "Example data",
  ownerHorseId: null,
  role: "broodmare",
  reproductiveStatus: "in_foal",
  recipStatus: null,
  recipSyncDate: null,
  recipNotes: "",
  notes: "",
  createdAt: "2026-12-01T12:00:00.000Z",
  updatedAt: "2026-12-20T12:00:00.000Z",
};
const pregnancy = {
  id: "preg-kait",
  carryingHorseId: horseId,
  donorHorseId: null,
  stallionId: null,
  stallionName: "Dash Ta Fame",
  cycleId: null,
  embryoTransferId: null,
  conceptionDate: "2026-03-01",
  expectedFoalingDate: "2027-02-04",
  foalWatchStartDate: "2027-01-15",
  status: "in_foal",
  notes: "Example data",
  createdAt: "2026-03-01T12:00:00.000Z",
  updatedAt: "2026-03-01T12:00:00.000Z",
};

async function mockExampleBarn(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") {
      return json({ user: { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" }, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ reproduction: true, pregnancyDelete: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Example data", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/inventory") {
      return json({ items: [{ id: horseId, horseName: "Bakers Kait", sex: "Mare", breed: "Quarter Horse", status: "Breeding", ownership: "client", clientName: "Example data" }] });
    }
    if (path === "/api/workspace/reproduction/overview") {
      return json({
        activeMares: 1,
        maresDueForCheckToday: 0,
        openSyncedRecips: 0,
        activeEmbryoTransfers: 0,
        inFoalCount: 1,
        foalWatchCount: 0,
        frozenEmbryosInStorage: 0,
        upcomingReminders: [],
      });
    }
    if (path === "/api/workspace/reproduction/mares") return json({ mares: [mare] });
    if (path === "/api/workspace/reproduction/recips") return json({ recips: [] });
    if (path === "/api/workspace/reproduction/embryo-transfers") return json({ embryoTransfers: [] });
    if (path === "/api/workspace/reproduction/reminders") return json({ reminders: [] });
    if (path === "/api/workspace/reproduction/pregnancies") return json({ pregnancies: [pregnancy] });
    if (path === "/api/workspace/reproduction/cycles") return json({ cycles: [] });
    if (path === "/api/workspace/reproduction/checks") return json({ checks: [] });
    if (path === "/api/workspace/reproduction/frozen-embryos") return json({ items: [] });
    if (path === "/api/workspace/reproduction/icsi-sessions") return json({ sessions: [] });
    if (path === "/api/workspace/reproduction/shares") return json({ shares: [] });
    if (path === "/api/workspace/reproduction/billing/presets") return json({ presets: [] });
    if (path === "/api/workspace/billing/clients") return json({ clients: [] });
    if (path === "/api/stallions/mine") return json({ stallions: [], access: { allowed: true }, writer: false });
    if (path === "/api/public/stallions") return json({ stallions: [], total: 0, page: 0, more: false });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    return json({});
  });
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
]) {
  test(`Example data foaling cards at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(45_000);
    await mockExampleBarn(page);
    await page.setViewportSize(viewport);
    await page.goto("/workspace/reproduction?tab=foaling");
    await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 30_000 });
    const card = page.locator("[data-pregnancy-id='preg-kait']");
    await expect(card.getByRole("button", { name: "Bakers Kait", exact: true })).toBeVisible();
    await expect(card.getByText("In foal to Dash Ta Fame")).toBeVisible();
    await page.evaluate(() => {
      if (document.getElementById("example-data-label")) return;
      const note = document.createElement("p");
      note.id = "example-data-label";
      note.textContent = "Example data";
      note.setAttribute("role", "note");
      note.style.cssText = "margin:0 0 8px;font:700 12px/1.4 Archivo,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;";
      document.querySelector(".rp-page")?.prepend(note);
    });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: `/opt/cursor/artifacts/pregnancy-foaling-${viewport.width}-example-data.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: "More actions for Bakers Kait" }).click();
    await expect(page.getByRole("menuitem", { name: "Delete" })).toBeVisible();
    await page.screenshot({
      path: `/opt/cursor/artifacts/pregnancy-delete-menu-${viewport.width}-example-data.png`,
      fullPage: true,
    });
  });
}
