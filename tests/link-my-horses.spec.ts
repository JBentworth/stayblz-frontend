import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { mockWorkspace, stableId } from "./workspace-fixture";

const SHOTS = "/opt/cursor/artifacts";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  displayName: "Ada Owner",
  role: "member",
};

const breedingId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const racingId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
const linkedId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3";
const restingId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4";

const myHorses = [
  {
    ownerHorseId: breedingId,
    name: "Brood Star",
    sex: "Mare",
    breed: "Thoroughbred",
    color: "Bay",
    foalYear: 2018,
    status: "breeding",
    sire: "Tapit",
    dam: "Stormy Sunday",
    damSire: "Storm Cat",
    alreadyLinked: false,
    linkedMemberHorseId: null,
  },
  {
    ownerHorseId: racingId,
    name: "Race Mare",
    sex: "Mare",
    breed: "Quarter Horse",
    color: "Sorrel",
    foalYear: 2020,
    status: "racing",
    sire: "Dash Ta Fame",
    dam: "First Down",
    damSire: "First Down Dash",
    alreadyLinked: false,
    linkedMemberHorseId: null,
  },
  {
    ownerHorseId: linkedId,
    name: "Already Here",
    sex: "Mare",
    breed: "Thoroughbred",
    color: "Gray",
    foalYear: 2016,
    status: "retired",
    sire: "Curlin",
    dam: "Quiet Night",
    damSire: "Quiet American",
    alreadyLinked: true,
    linkedMemberHorseId: "inv-linked",
  },
  {
    ownerHorseId: restingId,
    name: "Rest Mare",
    sex: "Mare",
    breed: "Thoroughbred",
    color: "Chestnut",
    foalYear: 2017,
    status: "resting",
    sire: "Into Mischief",
    dam: "Layup Lady",
    damSire: "Tapit",
    alreadyLinked: false,
    linkedMemberHorseId: null,
  },
];

const inventoryBefore = [
  {
    id: "inv-linked",
    horseName: "Already Here",
    sex: "Mare",
    breed: "Thoroughbred",
    status: "Retired",
    ownership: "stable",
    ownerHorseId: linkedId,
    sire: "Curlin",
    dam: "Quiet Night",
    damSire: "Quiet American",
    age: 10,
    stable: "Test stable",
    valueUsd: 0,
    acquiredAt: "2026-01-01",
    saddlecloth: 0,
    silksColor: "#365b43",
    coatColor: "#704a32",
    maneColor: "#2f261e",
    blaze: false,
  },
  {
    id: "inv-client",
    horseName: "Client Mare",
    sex: "Mare",
    breed: "Quarter Horse",
    status: "Active",
    ownership: "client",
    clientName: "Riley Client",
    ownerHorseId: "client-horse",
    age: 8,
    stable: "Test stable",
    valueUsd: 0,
    acquiredAt: "2026-01-01",
    saddlecloth: 0,
    silksColor: "#365b43",
    coatColor: "#704a32",
    maneColor: "#2f261e",
    blaze: false,
  },
];

async function mockBarn(page: Page, options: { cards?: boolean; inventory?: typeof inventoryBefore } = {}) {
  const inventory = { items: [...(options.inventory ?? inventoryBefore)] };
  const linked = new Set(myHorses.filter((horse) => horse.alreadyLinked).map((horse) => horse.ownerHorseId));
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await mockWorkspace(page);
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me") return json({ user: member, passSeconds: 3600 });
    if (path === "/api/features") {
      return json({
        reproduction: true,
        stableInventoryCards: options.cards === true,
      });
    }
    if (path === "/api/workspaces") return json({ stables: [{ id: stableId, name: "Test stable", role: "owner" }] });
    if (path === "/api/workspaces/my-invitations") return json({ invitations: [] });
    if (path === "/api/inventory") return json({ items: inventory.items });
    if (path === "/api/inventory/my-horses") {
      return json({
        horses: myHorses.map((horse) => ({
          ...horse,
          alreadyLinked: linked.has(horse.ownerHorseId),
          linkedMemberHorseId: linked.has(horse.ownerHorseId) ? horse.linkedMemberHorseId ?? `inv-${horse.ownerHorseId}` : null,
        })),
      });
    }
    if (path === "/api/inventory/link-my-horses" && route.request().method() === "POST") {
      const body = route.request().postDataJSON() as { ownerHorseIds?: string[]; ownership?: string };
      const ids = body.ownerHorseIds ?? [];
      const added = [];
      for (const id of ids) {
        if (linked.has(id)) continue;
        const horse = myHorses.find((row) => row.ownerHorseId === id);
        if (!horse) continue;
        linked.add(id);
        const item = {
          id: `inv-${id}`,
          horseName: horse.name,
          sex: horse.sex,
          breed: horse.breed,
          status: horse.status === "breeding" ? "Breeding" : horse.status === "racing" ? "Active" : horse.status[0]!.toUpperCase() + horse.status.slice(1),
          ownership: body.ownership === "client" ? "client" : "stable",
          ownerHorseId: id,
          sire: horse.sire,
          dam: horse.dam,
          damSire: horse.damSire,
          age: 2026 - (horse.foalYear ?? 2020),
          stable: "Test stable",
          valueUsd: 0,
          acquiredAt: "2026-12-25",
          saddlecloth: 0,
          silksColor: "#365b43",
          coatColor: "#704a32",
          maneColor: "#2f261e",
          blaze: false,
        };
        inventory.items.push(item);
        added.push(item);
      }
      return json({ linked: added, linkedCount: added.length, skippedCount: ids.length - added.length });
    }
    if (path === "/api/workspace/reproduction/overview") {
      return json({
        activeMares: 0,
        maresDueForCheckToday: 0,
        openSyncedRecips: 0,
        activeEmbryoTransfers: 0,
        inFoalCount: 0,
        foalWatchCount: 0,
        frozenEmbryosInStorage: 0,
        upcomingReminders: [],
      });
    }
    if (path === "/api/workspace/reproduction/mares") return json({ mares: [] });
    if (path === "/api/workspace/reproduction/recips") return json({ recips: [] });
    if (path === "/api/workspace/reproduction/embryo-transfers") return json({ embryoTransfers: [] });
    if (path === "/api/workspace/reproduction/reminders") return json({ reminders: [] });
    if (path === "/api/workspace/reproduction/pregnancies") return json({ pregnancies: [] });
    if (path === "/api/workspace/reproduction/frozen-embryos") return json({ items: [] });
    if (path.startsWith("/api/messages")) return json({ personal: 0, alerts: [], alertsUnread: 0, conversations: [] });
    if (path === "/api/feed") return json({ posts: [] });
    if (path === "/api/team-messages") return json({ conversations: [] });
    if (path === "/api/horses") return json({ horses: [] });
    return json({});
  });
}

test("inventory picker filters My horses and links the selected stable horses", async ({ page }) => {
  await mockBarn(page, { cards: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/inventory");
  await expect(page.getByRole("button", { name: "Link from your 4 horses" })).toBeVisible();
  await expect(page.getByText("Linked to My horses")).toBeVisible();
  await expect(page.getByText("Sent by owner")).toBeVisible();
  await page.getByRole("button", { name: "Link from your 4 horses" }).click();
  const picker = page.getByRole("dialog", { name: "Link from My horses" });
  await expect(picker).toBeVisible();
  await picker.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
  const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(desktopOverflow).toBeLessThanOrEqual(1);
  await expect(picker.getByRole("button", { name: "All 4" })).toBeVisible();
  await expect(picker.getByRole("button", { name: "Breeding 1" })).toBeVisible();
  await expect(picker.getByText("Tapit x Stormy Sunday (Storm Cat)")).toBeVisible();
  await expect(picker.getByText("Already in workspace")).toBeVisible();
  await picker.getByRole("button", { name: "Breeding 1" }).click();
  await expect(picker.getByText("Brood Star")).toBeVisible();
  await expect(picker.getByText("Race Mare")).toHaveCount(0);
  await picker.getByRole("button", { name: "All 4" }).click();
  await picker.getByLabel("Search My horses").fill("Race");
  await expect(picker.getByText("Race Mare")).toBeVisible();
  await expect(picker.getByText("Brood Star")).toHaveCount(0);
  await picker.getByLabel("Search My horses").fill("");
  await picker.getByRole("button", { name: "Select all visible" }).click();
  await expect(picker.getByRole("button", { name: "Link 3 horses to Test stable" })).toBeEnabled();
  await picker.getByRole("button", { name: "Clear" }).click();
  await picker.getByLabel("Select Brood Star").check();
  await picker.getByRole("button", { name: "Link 1 horse to Test stable" }).click();
  await expect(picker).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Linked 1 horse to Test stable." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Brood Star" })).toBeVisible();
  await mkdir(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/link-my-horses-inventory-1280.png`, fullPage: true, animations: "disabled" });
});

test("inventory picker fits a 390px phone without overflow", async ({ page }) => {
  await mockBarn(page, { cards: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/inventory");
  await page.getByRole("button", { name: "Link from your 4 horses" }).click();
  const picker = page.getByRole("dialog", { name: "Link from My horses" });
  await expect(picker).toBeVisible();
  await picker.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished.catch(() => undefined))));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  const sheet = await picker.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return { width: rect.width, right: rect.right, viewport: window.innerWidth, bottom: rect.bottom, top: rect.top, height: window.innerHeight };
  });
  expect(sheet.top).toBeGreaterThanOrEqual(-1);
  expect(sheet.width).toBeLessThanOrEqual(sheet.viewport + 1);
  expect(sheet.right).toBeLessThanOrEqual(sheet.viewport + 1);
  expect(sheet.bottom).toBeLessThanOrEqual(sheet.height + 1);
  await expect(picker.getByRole("button", { name: "Select all visible" })).toBeVisible();
  await expect(picker.getByRole("button", { name: /Link 0 horses to Test stable/ })).toBeVisible();
  await mkdir(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/link-my-horses-picker-390.png`, animations: "disabled" });
});

test("inventory table view also offers Link from your 4 horses", async ({ page }) => {
  await mockBarn(page, { cards: false });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/inventory");
  await expect(page.getByRole("button", { name: "Add horse" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Link from your 4 horses" })).toBeVisible();
  await expect(page.getByText("Linked to My horses")).toBeVisible();
  await expect(page.getByText("Sent by owner")).toBeVisible();
  await page.getByRole("button", { name: "Link from your 4 horses" }).click();
  await expect(page.getByRole("dialog", { name: "Link from My horses" })).toBeVisible();
});

test("enroll a mare defaults to breeding mares and can show every mare", async ({ page }) => {
  await mockBarn(page, {
    inventory: [
      {
        id: "mare-breed",
        horseName: "Brood Star",
        sex: "Mare",
        breed: "Thoroughbred",
        status: "Breeding",
        ownership: "stable",
        ownerHorseId: breedingId,
        age: 8,
        stable: "Test stable",
        valueUsd: 0,
        acquiredAt: "2026-01-01",
        saddlecloth: 0,
        silksColor: "#365b43",
        coatColor: "#704a32",
        maneColor: "#2f261e",
        blaze: false,
      },
      {
        id: "mare-race",
        horseName: "Race Mare",
        sex: "Mare",
        breed: "Quarter Horse",
        status: "Active",
        ownership: "stable",
        age: 6,
        stable: "Test stable",
        valueUsd: 0,
        acquiredAt: "2026-01-01",
        saddlecloth: 0,
        silksColor: "#365b43",
        coatColor: "#704a32",
        maneColor: "#2f261e",
        blaze: false,
      },
      {
        id: "stallion-1",
        horseName: "Barn Stallion",
        sex: "Stallion",
        breed: "Thoroughbred",
        status: "Breeding",
        ownership: "stable",
        age: 12,
        stable: "Test stable",
        valueUsd: 0,
        acquiredAt: "2026-01-01",
        saddlecloth: 0,
        silksColor: "#365b43",
        coatColor: "#704a32",
        maneColor: "#2f261e",
        blaze: false,
      },
    ],
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/reproduction?tab=mares");
  await expect(page.getByRole("heading", { name: "Enroll a mare" })).toBeVisible();
  const dropdown = page.locator("#rp-enroll-horse");
  await expect(dropdown.locator("option", { hasText: "Brood Star" })).toHaveCount(1);
  await expect(dropdown.locator("option", { hasText: "Race Mare" })).toHaveCount(0);
  await expect(dropdown.locator("option", { hasText: "Barn Stallion" })).toHaveCount(0);
  await expect(page.getByLabel("Show all mares")).toBeVisible();
  await expect(page.getByRole("button", { name: "Link from My horses" })).toBeVisible();
  const enrollBox = await page.locator("#rp-enroll").evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return { right: rect.right, viewport: window.innerWidth };
  });
  expect(enrollBox.right).toBeLessThanOrEqual(enrollBox.viewport + 1);
  await page.getByLabel("Show all mares").check();
  await expect(dropdown.locator("option", { hasText: "Race Mare" })).toHaveCount(1);
  await expect(dropdown.locator("option", { hasText: "Barn Stallion" })).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await mkdir(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/enroll-mare-show-all-390.png`, animations: "disabled" });
});

test("enroll a mare can link a breeding mare from My horses", async ({ page }) => {
  await mockBarn(page, { inventory: [] });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/workspace/reproduction?tab=mares");
  await expect(page.getByText("No breeding mares are ready to enroll.")).toBeVisible();
  await page.getByRole("button", { name: "Link from My horses" }).click();
  const picker = page.getByRole("dialog", { name: "Link from My horses" });
  await picker.getByLabel("Select Brood Star").check();
  await picker.getByRole("button", { name: "Link 1 horse to Test stable" }).click();
  await expect(picker).toHaveCount(0);
  await expect(page.locator("#rp-enroll-horse").locator("option", { hasText: "Brood Star" })).toHaveCount(1);
});
