import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "owner",
  displayName: "Owner User",
  role: "member",
};
const stable = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", name: "North Barn", role: "owner" as const };

async function mockApp(
  page: Page,
  options: {
    features?: "ok" | "fail-once" | "fail" | "delay";
    workspaces?: "ok" | "fail-once" | "fail" | "delay";
  } = {},
) {
  let featuresCalls = 0;
  let workspaceCalls = 0;
  await page.addInitScript(() => localStorage.setItem("stayblz.theme", "light"));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/me" || path === "/api/auth/session" || path === "/api/auth/refresh") {
      return json({ user: member, passSeconds: 3600 });
    }
    if (path === "/api/features") {
      featuresCalls += 1;
      if (options.features === "delay") await new Promise((resolve) => setTimeout(resolve, 1500));
      if (options.features === "fail" || (options.features === "fail-once" && featuresCalls === 1)) {
        return route.fulfill({ status: 503, json: { error: "Stayblz is busy right now." } });
      }
      return json({ nominationsCalendar: true, entriesAhead: true });
    }
    if (path === "/api/workspaces") {
      workspaceCalls += 1;
      if (options.workspaces === "delay") await new Promise((resolve) => setTimeout(resolve, 1500));
      if (options.workspaces === "fail" || (options.workspaces === "fail-once" && workspaceCalls === 1)) {
        return route.fulfill({ status: 503, json: { error: "Stayblz is busy right now." } });
      }
      return json({ stables: [stable] });
    }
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

async function openStableMenu(page: Page) {
  const workspace = page.locator(".gx-sidebar .gx-workspace");
  if (!(await workspace.evaluate((el: HTMLDetailsElement) => el.open))) {
    await workspace.locator(":scope > summary").click();
  }
}

async function expectFullStableMenu(page: Page) {
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(page.locator(".gx-sidebar .gx-workspace > summary")).toBeVisible();
  await expect(nav.getByRole("link", { name: "Nominations" })).toBeVisible();
  await openStableMenu(page);
  await expect(nav.getByRole("link", { name: "Team chat" })).toBeVisible();
  await expect(page.locator(".gx-sidebar .gx-stable-only-name")).toHaveText("North Barn");
}

test("stayblz-data keeps the full sidebar when features fail once", async ({ page }) => {
  await mockApp(page, { features: "fail-once" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data");
  await expect(page.getByRole("heading", { name: /Entries/ })).toBeVisible();
  await expectFullStableMenu(page);
});

test("stayblz-data keeps Nominations from the last known flags when features stay down", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("stayblz.features.last", JSON.stringify({ nominationsCalendar: true }));
  });
  await mockApp(page, { features: "fail" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data");
  await expect(page.getByRole("heading", { name: /Entries/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Nominations" })).toBeVisible();
});

test("stayblz-data does not drop the stable while workspaces are still loading", async ({ page }) => {
  await mockApp(page, { workspaces: "delay" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data");
  await expect(page.getByRole("heading", { name: /Entries/ })).toBeVisible();
  await openStableMenu(page);
  await expect(page.getByText("No stable yet")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Create or join a stable" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Team chat" })).toBeVisible();
  await expect(page.locator(".gx-sidebar .gx-stable-only-name")).toHaveText(/Loading your stable|North Barn/);
  await expect(page.locator(".gx-sidebar .gx-stable-only-name")).toHaveText("North Barn");
});

test("stayblz-data restores the stable after a failed workspaces load without reloading", async ({ page }) => {
  await mockApp(page, { workspaces: "fail-once" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data");
  await expect(page.getByRole("heading", { name: /Entries/ })).toBeVisible();
  await expectFullStableMenu(page);
});

test("stayblz-data keeps the last known stable when workspaces stay down", async ({ page }) => {
  await page.addInitScript((row) => {
    sessionStorage.setItem(`stayblz.stables.${row.userId}`, JSON.stringify([row.stable]));
  }, { userId: member.id, stable });
  await mockApp(page, { workspaces: "fail" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/stayblz-data");
  await expect(page.getByRole("heading", { name: /Entries/ })).toBeVisible();
  await expectFullStableMenu(page);
  await expect(page.getByText("No stable yet")).toHaveCount(0);
});
