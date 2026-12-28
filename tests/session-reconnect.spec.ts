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

async function seedSignedInHint(page: Page) {
  await page.addInitScript(() => localStorage.setItem("stayblz.session", "1"));
}

async function mockApis(
  page: Page,
  session: (route: { fulfill: (response: { status?: number; json: unknown }) => Promise<void> }) => Promise<void> | void,
  authDown = false,
) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") return session(route);
    // A restart 502 hits the fallback /me and refresh routes too, not only /session.
    if (authDown && (path === "/api/auth/me" || path === "/api/auth/refresh"))
      return route.fulfill({ status: 502, json: { error: "Bad gateway" } });
    if (path === "/api/auth/me") return route.fulfill({ json: { user: member } });
    if (path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    return route.fulfill({ json: {} });
  });
}

test("a transient 502 on session restore shows reconnect instead of log in", async ({ page }) => {
  await seedSignedInHint(page);
  await mockApis(page, (route) => route.fulfill({ status: 502, json: { error: "Bad gateway" } }), true);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Stayblz is briefly unavailable" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in with a different account" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("stayblz.session"))).toBe("1");
});

test("Retry restores the session after /api/auth/session recovers", async ({ page }) => {
  let recovered = false;
  await seedSignedInHint(page);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") {
      if (!recovered) return route.fulfill({ status: 502, json: { error: "Bad gateway" } });
      return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    }
    if (!recovered && (path === "/api/auth/me" || path === "/api/auth/refresh"))
      return route.fulfill({ status: 502, json: { error: "Bad gateway" } });
    if (path === "/api/auth/me") return route.fulfill({ json: { user: member } });
    if (path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Stayblz is briefly unavailable" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Retry" })).toBeEnabled();
  recovered = true;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Member User").first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("heading", { name: "Stayblz is briefly unavailable" })).toHaveCount(0);
});

test("a real signed-out session still opens log in", async ({ page }) => {
  await seedSignedInHint(page);
  await mockApis(page, (route) => route.fulfill({ json: { user: null } }));
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Log in", exact: true }).last()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Stayblz is briefly unavailable" })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("stayblz.session"))).toBe("0");
});

test("renewPass retries a 502 refresh and keeps the signed-in session", async ({ page }) => {
  let refreshCalls = 0;
  let bounced = false;
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.account-owner", user.id);
  }, snapshot);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") return route.fulfill({ json: { user: member, passSeconds: 3600 } });
    if (path === "/api/auth/refresh") {
      refreshCalls += 1;
      if (refreshCalls === 1) return route.fulfill({ status: 502, json: { error: "Bad gateway" } });
      return route.fulfill({ json: { user: member } });
    }
    if (!path.startsWith("/api/auth/") && !bounced) {
      bounced = true;
      return route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    }
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/features") return route.fulfill({ json: {} });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: true } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, team: 0, requests: 0 } });
    return route.fulfill({ json: {} });
  });
  await page.goto("/account/preferences");
  await expect(page.getByRole("heading", { name: /Preferences/ }).first()).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => refreshCalls, { timeout: 8_000 }).toBeGreaterThanOrEqual(2);
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("stayblz.session"))).toBe("1");
});
