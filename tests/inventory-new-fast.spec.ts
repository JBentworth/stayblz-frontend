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

async function mock(page: Page, delayMs: number) {
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") return json({ user: member });
    if (path === "/api/workspaces") return json({ stables: [{ id: STABLE, name: "North Barn", role: "owner" }] });
    if (path === "/api/features" || path === "/api/inventory") {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      if (path === "/api/features") return json({ stableInventoryCards: true });
      return json({ items: [] });
    }
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    return json({});
  });
}

test("inventory?new=1 opens Add horse without waiting for features or the horse list", async ({ page }) => {
  await mkdir(SHOTS, { recursive: true });
  await mock(page, 6_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const started = Date.now();
  await page.goto("/inventory?new=1");
  await expect(page.getByRole("dialog", { name: "Add a horse" })).toBeVisible({ timeout: 3_000 });
  expect(Date.now() - started).toBeLessThan(4_000);
  await expect(page.getByText("Opening Stayblz…")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/inventory-new-fast-1280.png`, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${SHOTS}/inventory-new-fast-390.png`, animations: "disabled" });
});
