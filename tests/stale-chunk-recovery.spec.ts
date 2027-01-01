import { expect, test, type Page } from "@playwright/test";

// SB-055: a mid-session deploy that 404s a lazy page chunk must show the outdated recovery
// screen immediately, without bouncing back to the previous route or hanging on Loading.

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
};

async function signedIn(page: Page) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/features") return json({ nominationsCalendar: true, entriesAhead: true });
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/stayblz-data/formfav/status") return json({ enabled: true });
    if (path === "/api/stayblz-data/formfav/meetings") {
      return json({ from: "2026-12-24", to: "2026-12-24", partial: false, meetings: [] });
    }
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, team: 0, requests: 0 });
    if (path === "/api/ai/status") return json({ available: true, complimentary: false });
    if (path === "/api/claim-game/status") return json({ available: true, complimentary: false });
    return json({});
  });
}

test("a stale lazy-route chunk shows the newer-version recovery screen without hanging", async ({ page }) => {
  await signedIn(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data");
  await expect(page.getByRole("heading", { name: /Entries/ })).toBeVisible({ timeout: 15_000 });

  await page.route("**/src/claim-game/ClaimGamePage.tsx*", (route) =>
    route.fulfill({ status: 404, contentType: "text/plain", body: "missing chunk" }),
  );

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Claim Game" }).click();

  await expect(page.getByRole("heading", { name: "A newer version of Stayblz is ready" })).toBeVisible({
    timeout: 8_000,
  });
  await expect(page.locator("#workspace-content").getByRole("button", { name: "Reload" })).toBeVisible();
  await expect(page.locator(".page-loading")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /Entries & Results/ })).toHaveCount(0);
  await expect(page).toHaveURL(/\/claim-game/);
});

test("Reload on the stale-chunk recovery screen opens Claim Game after the file is back", async ({ page }) => {
  await signedIn(page);
  let block = true;
  await page.route("**/src/claim-game/ClaimGamePage.tsx*", (route) => {
    if (block) return route.fulfill({ status: 404, contentType: "text/plain", body: "missing chunk" });
    return route.continue();
  });

  await page.goto("/stayblz-data");
  await expect(page.getByRole("heading", { name: /Entries/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Claim Game" }).click();
  await expect(page.getByRole("heading", { name: "A newer version of Stayblz is ready" })).toBeVisible({
    timeout: 8_000,
  });

  const before = await page.evaluate(() => performance.timeOrigin);
  block = false;
  await Promise.all([
    page.waitForEvent("load"),
    page.locator("#workspace-content").getByRole("button", { name: "Reload" }).click(),
  ]);
  const after = await page.evaluate(() => performance.timeOrigin);
  expect(after).not.toBe(before);
  await expect(page.getByRole("heading", { name: "A newer version of Stayblz is ready" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Claim Game", exact: true })).toBeVisible();
  await expect(page).not.toHaveURL(/[?&](?:v|_sv)=/);
});
