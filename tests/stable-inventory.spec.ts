import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LINKED = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  platformRole: "member",
  emailVerified: true,
  profile: { firstName: "Owner", lastName: "User" },
};

const own = {
  id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  horseName: "Preview Yearling",
  breed: "Thoroughbred",
  sex: "Filly",
  age: 3,
  status: "Active",
  stable: "North Barn",
  ownership: "stable",
  valueUsd: 0,
  acquiredAt: "2026-03-01",
  saddlecloth: 0,
  silksColor: "#365b43",
  coatColor: "#704a32",
  maneColor: "#2f261e",
  blaze: false,
  sire: "Justify",
  dam: "Magnolia",
  damSire: "Tapit",
  ownerHorseId: LINKED,
  photoVersion: null,
};

const client = {
  ...own,
  id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  horseName: "Client Mare",
  sex: "Mare",
  age: 6,
  status: "Retired",
  ownership: "client",
  clientName: "Example Owner",
  valueUsd: 25000,
  saddlecloth: 4,
  sire: "Omaha Beach",
  dam: "Blenheim Palace",
  damSire: "Northern Dancer",
  ownerHorseId: null,
};

const communityHorse = {
  id: LINKED,
  ownerId: member.id,
  name: "Preview Yearling",
  breed: "Thoroughbred",
  sex: "filly",
  foaledYear: 2023,
  color: "Bay",
  sire: "Justify",
  dam: "Magnolia",
  damSire: "Tapit",
  status: "racing",
  trainer: "",
  location: "",
  description: "",
  coverImageId: null,
  imageCount: 0,
  images: [],
  records: [],
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: null, lastRace: null },
  mine: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  owner: { id: member.id, name: "Owner User", headline: "Owner", isFollowing: false, me: true },
};

async function mock(page: import("@playwright/test").Page, cards: boolean) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") {
      return json(cards ? {
        stableInventoryCards: true,
        registryDocumentCenter: false,
        registryFilings: false,
        breedConfirmation: false,
        filingWizard: false,
        nominationsCalendar: false,
        workoutVideos: false,
        ownershipStates: false,
      } : {});
    }
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "North Barn", role: "owner" }] });
    if (path === "/api/inventory") return json({ items: [own, client] });
    if (path === `/api/community/horses/${LINKED}`) return json({ horse: communityHorse });
    if (path.endsWith("/posts")) return json({ posts: [], next: null });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path.startsWith("/api/messages")) return json({ conversations: [], personal: 0, alerts: [], alertsUnread: 0 });
    return json({});
  });
}

test("the inventory table stays until the flag is on", async ({ page }) => {
  await mock(page, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/inventory");
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByLabel("Show which horses")).toBeVisible();
});

test("inventory cards, filters, and the horse profile", async ({ page }) => {
  test.setTimeout(90000);
  await mkdir(SHOTS, { recursive: true });
  await mock(page, true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/inventory");
  await expect(page.getByRole("heading", { name: "Preview Yearling" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Client Mare" })).toBeVisible();
  await expect(page.getByText("2 of 2 records")).toBeVisible();
  await expect(page.getByText("Justify")).toBeVisible();
  await expect(page.getByText("$0")).toHaveCount(0);
  await expect(page.locator(".saddlecloth")).toHaveCount(0);
  await expect(page.getByText("$25,000")).toBeVisible();
  await expect(page.getByText("Client", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Filter · All" }).click();
  await expect(page.getByRole("dialog", { name: "Filter horses" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/stable-inventory-filter-390.png`, animations: "disabled" });
  await page.getByRole("dialog", { name: "Filter horses" }).getByRole("button", { name: "Client horses" }).click();
  await expect(page.getByRole("heading", { name: "Preview Yearling" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Client Mare" })).toBeVisible();
  await expect(page.getByText("1 of 2 records")).toBeVisible();
  await page.getByRole("button", { name: "Filter · Client horses" }).click();
  await page.getByRole("dialog", { name: "Filter horses" }).getByRole("button", { name: "All" }).click();

  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra).toBe(0);
  await page.screenshot({ path: `${SHOTS}/stable-inventory-390.png`, animations: "disabled" });

  await page.getByRole("link", { name: "Open Preview Yearling's profile" }).click();
  await expect(page.getByRole("heading", { name: "Preview Yearling", level: 1 })).toBeVisible();
  const record = page.getByText("Stable-owned");
  await expect(record).toBeVisible();
  await record.scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Edit stable record" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/stable-inventory-profile-390.png`, animations: "disabled" });

  await page.goto("/inventory");
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(page.getByRole("button", { name: "Active", exact: true })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/stable-inventory-768.png`, animations: "disabled" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: `${SHOTS}/stable-inventory-1440.png`, animations: "disabled" });

  await page.getByRole("button", { name: "Add horse", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Add a horse" })).toBeVisible();
});
