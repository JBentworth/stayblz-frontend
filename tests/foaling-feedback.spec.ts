import { expect, test, type Page } from "@playwright/test";
import { mockWorkspace, stableId } from "./workspace-fixture";

const user = { id: "11111111-1111-4111-8111-111111111111", displayName: "Ada Owner", role: "member" };
const donorId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const recipId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const pregnancyId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const racingId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

async function capture(page: Page, path: string) {
  await page.addStyleTag({ content: ".gx-header,.gx-tabbar,.gx-tabbar-safe{visibility:hidden!important}" });
  await page.screenshot({ path, fullPage: false });
}

async function mockFoalRaces(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return json({ user, passSeconds: 3600 });
    if (path === "/api/features") return json({ foalRaceUpdates: true, reproduction: true, foalingAutoBilling: true, recipFoalingAlerts: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Test stable", role: "owner" }] });
    if (path === "/api/community/me") {
      return json({
        person: { id: user.id, name: "Ada Owner", headline: "", followers: 0 },
        settings: { horseVisibility: "members" },
      });
    }
    if (path === `/api/community/people/${user.id}/horses`) {
      return json({
        horses: [{
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          ownerId: user.id,
          name: "Miss Matzoball",
          breed: "Quarter Horse",
          sex: "mare",
          foaledYear: 2014,
          color: "",
          sire: "",
          dam: "",
          damSire: "",
          status: "breeding",
          trainer: "",
          location: "",
          description: "",
          visibility: "members",
          coverImageId: null,
          imageCount: 0,
          stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
          mine: true,
          role: "lead",
          images: [],
          records: [],
          owner: { id: user.id, name: "Ada Owner", headline: "", isFollowing: false, me: true },
        }],
      });
    }
    if (path === "/api/foal-races") {
      return json({
        parents: [{ name: "Miss Matzoball", key: "miss matzoball", source: "my_horses", horseId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }],
        races: [{
          horseName: "Louisiana Baby",
          horseKey: "gallops|louisiana baby",
          racingHorseId: racingId,
          parentName: "Miss Matzoball",
          parentRole: "dam",
          relation: "foal",
          raceDate: "2026-12-31",
          track: "los-alamitos",
          raceNumber: 4,
          status: "entered",
          position: null,
          following: false,
        }, {
          horseName: "Miss Matzoball",
          horseKey: "gallops|miss matzoball",
          racingHorseId: null,
          parentName: "Miss Matzoball",
          parentRole: "self",
          relation: "self",
          raceDate: "2026-12-20",
          track: "los-alamitos",
          raceNumber: 2,
          status: "result",
          position: 1,
          following: false,
        }],
      });
    }
    if (path === "/api/my-racing/follows" && route.request().method() === "POST") return json({ state: { horse: true, family: false, person: false, relatives: 0, total: 1 } });
    return json({});
  });
}

async function mockRecipFoaling(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page, "owner");
  const donor = {
    id: "m-donor",
    memberHorseId: donorId,
    horseName: "Metallic Cat",
    ownership: "client",
    clientName: "Dana Owner",
    ownerHorseId: null,
    role: "donor",
    reproductiveStatus: "open",
    recipStatus: null,
    recipSyncDate: null,
    recipNotes: "",
    notes: "",
    createdAt: "2026-12-01T12:00:00.000Z",
    updatedAt: "2026-12-20T12:00:00.000Z",
  };
  const recip = {
    ...donor,
    id: "m-recip",
    memberHorseId: recipId,
    horseName: "Recip 12",
    ownership: "stable",
    clientName: "",
    role: "recip",
    reproductiveStatus: "pregnant",
    recipStatus: "pregnant",
  };
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user, passSeconds: 3600 });
    if (path === "/api/features") return json({ reproduction: true, recipFoalingAlerts: true, foalingAutoBilling: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Test stable", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/inventory") {
      return json({
        items: [
          { id: donorId, horseName: "Metallic Cat", sex: "Mare", breed: "Quarter Horse", status: "Breeding", ownership: "client", clientName: "Dana Owner" },
          { id: recipId, horseName: "Recip 12", sex: "Mare", breed: "Quarter Horse", status: "Breeding", ownership: "stable", clientName: "" },
        ],
      });
    }
    if (path === "/api/workspace/reproduction/overview") {
      return json({ activeMares: 2, maresDueForCheckToday: 0, openSyncedRecips: 0, activeEmbryoTransfers: 0, inFoalCount: 1, foalWatchCount: 0, frozenEmbryosInStorage: 0, upcomingReminders: [] });
    }
    if (path === "/api/workspace/reproduction/mares") return json({ mares: [donor, recip] });
    if (path === "/api/workspace/reproduction/recips") return json({ recips: [recip] });
    if (path === "/api/workspace/reproduction/embryo-transfers") return json({ embryoTransfers: [] });
    if (path === "/api/workspace/reproduction/reminders") return json({ reminders: [] });
    if (path === "/api/workspace/reproduction/pregnancies" && route.request().method() === "GET") {
      return json({
        pregnancies: [{
          id: pregnancyId,
          carryingHorseId: recipId,
          donorHorseId: donorId,
          stallionId: null,
          stallionName: "First Moonflash",
          cycleId: null,
          embryoTransferId: null,
          conceptionDate: "2026-03-01",
          expectedFoalingDate: "2027-02-04",
          foalWatchStartDate: "2027-01-15",
          status: "foaled",
          notes: "",
          createdAt: "2026-03-01T12:00:00.000Z",
          updatedAt: "2026-04-10T12:00:00.000Z",
        }],
      });
    }
    if (path === `/api/workspace/reproduction/pregnancies/${pregnancyId}`) {
      return json({
        pregnancy: {
          id: pregnancyId,
          carryingHorseId: recipId,
          donorHorseId: donorId,
          stallionName: "First Moonflash",
          conceptionDate: "2026-03-01",
          expectedFoalingDate: "2027-02-04",
          foalWatchStartDate: "2027-01-15",
          status: "foaled",
          notes: "",
        },
        watchLogs: [],
        foaling: { id: "f1", pregnancyId, foaledAt: "2026-04-10", foalSex: "filly", billingChargeId: "chg-foal", createdMemberHorseId: null },
      });
    }
    if (path === "/api/workspace/reproduction/cycles") return json({ cycles: [] });
    if (path === "/api/workspace/reproduction/checks") return json({ checks: [] });
    if (path === "/api/workspace/reproduction/frozen-embryos") return json({ items: [] });
    if (path === "/api/workspace/reproduction/foaling-billing/overview") {
      return json({ stays: [], charges: [], presets: [], canSettle: true });
    }
    if (path === "/api/workspace/reproduction/clients") return json({ clients: [] });
    return json({});
  });
}

test("My horses shows inventory and foal race updates and a follow action", async ({ page }) => {
  test.setTimeout(60_000);
  await mockFoalRaces(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/account/horses");
  await expect(page.getByRole("heading", { name: "Race updates" })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText("Foal race updates couldn't be loaded.")).toHaveCount(0);
  await expect(page.getByText("Louisiana Baby")).toBeVisible();
  await expect(page.getByText("Foal of Miss Matzoball")).toBeVisible();
  await expect(page.getByText("In your inventory")).toBeVisible();
  await expect(page.getByText("Finished 1st")).toBeVisible();
  await expect(page.getByText("Dec 31, 2026")).toBeVisible();
  await expect(page.getByRole("button", { name: "Follow", exact: true })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Follow", exact: true }).first()).toBeEnabled();
  await expect(page.getByText("Los Alamitos · Race 4")).toBeVisible();
  await page.locator("#foal-races").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await capture(page, "/opt/cursor/artifacts/foal_races_1280.png");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { name: "Race updates" })).toBeVisible({ timeout: 45_000 });
  await page.locator("#foal-races").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await capture(page, "/opt/cursor/artifacts/foal_races_390.png");
  await page.locator(".cm-horse-stats").first().scrollIntoViewIfNeeded();
  await capture(page, "/opt/cursor/artifacts/foal_races_390_stats.png");
});

test("foaling can open a recipient pregnancy with the donor mare and show the Barn Office charge", async ({ page }) => {
  await mockRecipFoaling(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/reproduction?tab=foaling");
  await expect(page.getByRole("heading", { name: "Open a pregnancy" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel("Donor mare")).toHaveCount(0);
  await page.getByLabel("Carrying mare").selectOption(recipId);
  await expect(page.getByLabel("Donor mare")).toBeVisible();
  await expect(page.getByText("Recipient mare. Choose the donor mare, the genetic mother of the foal.")).toBeVisible();
  await page.getByLabel("Donor mare").selectOption(donorId);
  await page.getByRole("button", { name: "View Details" }).click();
  await expect(page.getByText("Billed in Barn Office")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Barn Office" })).toBeVisible();
  await page.getByRole("heading", { name: "Foal watch · Recip 12" }).evaluate((el) => el.scrollIntoView({ block: "start" }));
  await capture(page, "/opt/cursor/artifacts/recip_foaling_1280.png");
  await page.getByRole("heading", { name: "Open a pregnancy" }).evaluate((el) => el.scrollIntoView({ block: "start" }));
  await capture(page, "/opt/cursor/artifacts/recip_foaling_1280_form.png");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("heading", { name: "Open a pregnancy" }).scrollIntoViewIfNeeded();
  await capture(page, "/opt/cursor/artifacts/recip_foaling_390.png");
  await page.getByRole("button", { name: "Save pregnancy" }).scrollIntoViewIfNeeded();
  await capture(page, "/opt/cursor/artifacts/recip_foaling_390_save.png");
  await page.getByRole("heading", { name: "Foal watch · Recip 12" }).evaluate((el) => el.scrollIntoView({ block: "start" }));
  await capture(page, "/opt/cursor/artifacts/recip_foaling_390_watch.png");
});

test("foaling billing says recorded foalings go to Barn Office", async ({ page }) => {
  await mockRecipFoaling(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/reproduction?tab=foaling-billing");
  await expect(page.getByText("Recording a foaling also adds the foaling fee there.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Open Barn Office Invoices" })).toBeVisible();
  await capture(page, "/opt/cursor/artifacts/foaling_billing_1280.png");
  await page.setViewportSize({ width: 390, height: 844 });
  await capture(page, "/opt/cursor/artifacts/foaling_billing_390.png");
});
