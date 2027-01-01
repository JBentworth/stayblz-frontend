import { test, expect, type Page } from "@playwright/test";

const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  actingRole: null,
  email: "member@example.test",
  emailVerified: true,
  mfa: { enabled: false, verified: false },
  profile: { firstName: "Member", lastName: "User", country: "PH", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2026-11-11T00:00:00Z", updatesPopup: true },
};

async function api(page: Page, me: Record<string, unknown> | null) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh")
      return me ? route.fulfill({ json: { user: me } }) : route.fulfill({ status: 401, json: { error: "Sign in to continue." } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/public/racing-overview")
      return route.fulfill({ json: { sections: { racecards: [], results: [], workouts: [], horses: [], jockeys: [], trainers: [], stakes: [], notes: [] }, fetchedAt: "2026-11-10T00:00:00Z" } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false, signedIn: !!me } });
    return route.fulfill({ status: 503, json: { error: "Service unavailable" } });
  });
}

test("Terms of Service cover copying, bots, and signed-in use", async ({ page }) => {
  await api(page, null);
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: "Terms of Service", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No copying or knock-offs" })).toBeVisible();
  await expect(page.getByText("reverse engineer, decompile, disassemble", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No bots or automated access" })).toBeVisible();
  await expect(page.getByText("bots, scrapers, crawlers, spiders, automated scripts, headless browsers, AI agents", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Internal and signed-in use" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Enforcement, suspension and termination" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contact" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Footer navigation" }).getByRole("link", { name: "Terms of Service" })).toBeVisible();
});

test("/terms-of-service opens the Terms of Service", async ({ page }) => {
  await api(page, null);
  await page.goto("/terms-of-service");
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByRole("heading", { name: "Terms of Service", level: 1 })).toBeVisible();
});

test("log in tells people that using Stayblz means agreeing to the terms", async ({ page }) => {
  await api(page, null);
  await page.goto("/login");
  await expect(page.getByText("By logging in you agree to the")).toBeVisible();
  await expect(page.getByRole("link", { name: "Terms of Service" }).first()).toBeVisible();
  await page.getByRole("navigation", { name: "More from Stayblz" }).getByRole("link", { name: "Terms of Service & Privacy" }).click();
  await expect(page).toHaveURL(/\/legal$/);
  await expect(page.getByRole("heading", { name: "Terms of Service & Privacy Notice", level: 1 })).toBeVisible();
});

test("signed-in account and footer link to the Terms of Service", async ({ page }) => {
  await api(page, member);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/account");
  await expect(page.locator(".acct-related").getByRole("link", { name: "Terms of Service" })).toBeVisible();
  await expect(page.locator("footer.gx-footer").getByRole("link", { name: "Terms of Service" })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.locator("footer.gx-footer").getByRole("link", { name: "Terms of Service" })).toBeVisible();
});
