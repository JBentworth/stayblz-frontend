import { mkdir } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = "/opt/cursor/artifacts";
const STABLE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
  profile: { firstName: "Owner", lastName: "User" },
};
const horse = {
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
};

async function mock(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/features") return json({ stableInventoryCards: true });
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "North Barn", role: "owner" }] });
    if (path === "/api/inventory") return json({ items: [horse] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    return json({});
  });
}

test("inventory search with no matches offers Clear filters, and chips are not duplicated", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/inventory");
  await expect(page.getByRole("heading", { name: "Preview Yearling" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Filter ·/ })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Filter horses" })).toBeVisible();
  await page.getByLabel("Search inventory").fill("no-such-horse");
  await expect(page.getByText("No horses match your search")).toBeVisible();
  await expect(page.getByText("No horses registered yet.")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/inventory-search-empty-1280.png`, fullPage: true, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("group", { name: "Filter horses" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/inventory-search-empty-390.png`, fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByRole("heading", { name: "Preview Yearling" })).toBeVisible();
  await expect(page.getByLabel("Search inventory")).toHaveValue("");
});
