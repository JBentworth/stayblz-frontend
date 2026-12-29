import { expect, test, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  actingRole: null,
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "PH", racingRole: "fan" },
};

const snapshot = {
  id: member.id,
  username: member.username,
  displayName: member.displayName,
  role: member.role,
  platformRole: member.platformRole,
};

async function seedCachedSession(page: Page) {
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.account-owner", user.id);
  }, snapshot);
}

async function mockSignedInApis(page: Page, session: (route: { fulfill: (response: { json: unknown }) => Promise<void> }) => Promise<void> | void) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") return session(route);
    if (path === "/api/auth/me") return route.fulfill({ json: { user: member } });
    if (path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    return route.fulfill({ json: {} });
  });
}

test("a cached user snapshot opens the app while /api/auth/session revalidates", async ({ page }) => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  let sessionAsked = 0;
  await seedCachedSession(page);
  await mockSignedInApis(page, async (route) => {
    sessionAsked += 1;
    await held;
    await route.fulfill({ json: { user: { ...member, displayName: "Fresh Member" }, passSeconds: 3600 } });
  });
  await page.goto("/account/preferences");
  await expect(page.getByRole("heading", { name: /Preferences/ }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("status", { name: "Loading Stayblz" })).toHaveCount(0);
  await expect(page.getByText("Member User").first()).toBeVisible();
  expect(sessionAsked).toBeGreaterThan(0);
  release();
  await expect(page.getByText("Fresh Member").first()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("stayblz.session"))).toBe("1");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("stayblz.session.user") || "null")?.displayName)).toBe("Fresh Member");
});

test("a background signed-out session clears the cached snapshot and opens log in", async ({ page }) => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  await seedCachedSession(page);
  await mockSignedInApis(page, async (route) => {
    await held;
    await route.fulfill({ json: { user: null } });
  });
  await page.goto("/account/preferences");
  await expect(page.getByRole("heading", { name: /Preferences/ }).first()).toBeVisible({ timeout: 15_000 });
  release();
  await expect(page.getByRole("button", { name: "Log in", exact: true }).last()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("stayblz.session"))).toBe("0");
  expect(await page.evaluate(() => localStorage.getItem("stayblz.session.user"))).toBeNull();
});

test("a stalled session check leaves the cached app usable without a false unreachable banner", async ({ page }) => {
  await seedCachedSession(page);
  await mockSignedInApis(page, async (route) => {
    await new Promise(() => undefined);
    await route.fulfill({ json: { user: member } });
  });
  await page.goto("/account/preferences");
  await expect(page.getByRole("heading", { name: /Preferences/ }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("status", { name: "Loading Stayblz" })).toHaveCount(0);
  // Session checks use their own timeout. One timed-out request is not an unreachable server.
  await page.waitForTimeout(6000);
  await expect(page.getByRole("status", { name: "Connection status" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /Preferences/ }).first()).toBeVisible();
});

test("a stalled session check without a snapshot falls back instead of hanging the splash", async ({ page }) => {
  // boot.js waits 20s, then the app session check waits another 20s. Leave room for both.
  test.setTimeout(75_000);
  await page.addInitScript(() => localStorage.setItem("stayblz.session", "1"));
  await page.route("**/api/auth/session", async () => {
    await new Promise(() => undefined);
  });
  await page.route("**/api/auth/me", async () => {
    await new Promise(() => undefined);
  });
  await page.route("**/api/auth/refresh", (route) => route.fulfill({ status: 401, json: { error: "Sign in" } }));
  await page.goto("/login");
  await expect(page.getByText("Opening Stayblz…")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Stayblz is briefly unavailable" })).toBeVisible({ timeout: 55_000 });
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toHaveCount(0);
  await expect(page.getByRole("status", { name: "Loading Stayblz" })).toHaveCount(0);
});
