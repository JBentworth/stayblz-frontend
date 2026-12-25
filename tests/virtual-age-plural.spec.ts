import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const HORSE = "22222222-2222-4222-8222-222222222222";
const OWNER = "44444444-4444-4444-8444-444444444444";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  profile: { firstName: "Owner", lastName: "User" },
};

const yearling = {
  id: HORSE,
  ownerId: OWNER,
  name: "Yearling Star",
  breed: "Thoroughbred",
  sex: "gelding",
  foaledYear: 2025,
  color: "Bay",
  sire: "Sire",
  dam: "Dam",
  status: "racing",
  trainer: "",
  location: "",
  description: "",
  coverImageId: null,
  stats: { starts: 0, wins: 0, places: 0, shows: 0, earningsCents: 0, lastRace: null },
  mine: false,
  createdAt: "2026-11-01T12:00:00Z",
  updatedAt: "2026-11-01T12:00:00Z",
  owner: { id: OWNER, name: "Sam Seller", headline: "", isFollowing: false, me: false },
};

async function mock(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({});
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "North Barn", role: "owner" }] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/workspace/virtual") return json({ horses: [], limit: 300 });
    if (path === "/api/community/public-horses") return json({ horses: [yearling], next: null });
    if (path === "/api/community/public-horses/breeds") return json({ breeds: ["Thoroughbred"] });
    if (path === `/api/community/horses/${HORSE}`) return json({ horse: { ...yearling, images: [], records: [] } });
    return json({});
  });
}

test("virtual public horses say 1 yr for a yearling", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/workspace/virtual?vtab=public&vshow=members");
  const row = page.locator(`[data-horse="Yearling Star"]`);
  await expect(row).toBeVisible();
  await expect(row.getByText("Gelding · 1 yr")).toBeVisible();
  await expect(row.getByText("1 yrs")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/virtual-age-plural-1280.png`, fullPage: true, animations: "disabled" });

  await row.getByRole("button", { name: "Open Yearling Star" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Thoroughbred · 1 yr · Gelding")).toBeVisible();
  await expect(dialog.getByText("1 yrs")).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/virtual-age-plural-390.png`, fullPage: true, animations: "disabled" });
});
