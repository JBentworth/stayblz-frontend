import { expect, test, type Page } from "@playwright/test";

const admin = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "admin@example.test",
  displayName: "Admin User",
  role: "admin",
  platformRole: "admin",
  email: "admin@example.test",
  emailVerified: true,
  teamTasks: true,
  profile: { firstName: "Admin", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

async function mockApp(page: Page, options: { featuresDelayMs?: number; racingDelayMs?: number } = {}) {
  const seen: { path: string; at: number }[] = [];
  await page.addInitScript((user) => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.session", "1");
    localStorage.setItem("stayblz.session.user", JSON.stringify(user));
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
  }, admin);
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    seen.push({ path, at: Date.now() });
    const json = (body: unknown) => route.fulfill({ json: body });
    if (path === "/api/auth/session" || path === "/api/auth/me" || path === "/api/auth/refresh") return json({ user: admin, passSeconds: 3600 });
    if (path === "/api/features") {
      if (options.featuresDelayMs) await new Promise((resolve) => setTimeout(resolve, options.featuresDelayMs));
      return json({
        alertSettings: true,
        uxPolish1222: true,
        ownershipStates: true,
        transfers: true,
        breedConfirmation: true,
        stallionBreedingReport: true,
      });
    }
    if (path === "/api/workspaces") return json({ stables: [] });
    if (path === "/api/updates") return json({ updates: [], pinned: [], hasMore: false, signedIn: true });
    if (path === "/api/messages/unread") return json({ personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: 0 });
    if (path === "/api/notifications/settings") {
      return json({
        settings: { enabled: true, chatMessages: true, chatRequests: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
        categories: [],
        push: { available: false, publicKey: null },
      });
    }
    if (path === "/api/notifications/alerts") return json({ items: [], unread: 0 });
    if (path === "/api/ai/status") return json({ available: false });
    if (path === "/api/ai/assistant/reminders") return json({ items: [] });
    if (path === "/api/claim-game/status") return json({ available: false });
    if (path.startsWith("/api/tv/")) return json({ state: "offline", live: [], latest: null });
    if (path === "/api/alerts/prefs") return json({ prefs: { timezone: "America/Denver", quietStart: 21, quietEnd: 7, dailyPushCap: 5, liveRacing: true } });
    if (path === "/api/my-racing/preferences") return json({ preferences: { email_enabled: true } });
    if (path === "/api/admin/racing/tracks" || path === "/api/admin/racing/days") {
      if (options.racingDelayMs) await new Promise((resolve) => setTimeout(resolve, options.racingDelayMs));
      return json(path.endsWith("/tracks") ? { tracks: [] } : { days: [] });
    }
    if (path === "/api/admin/stables") return json({ stables: [] });
    if (path === "/api/admin/accounts") return json({ accounts: [] });
    if (path === "/api/admin/care/claims") return json({ claims: [] });
    if (path === "/api/admin/care/transfers") return json({ transfers: [] });
    if (path === "/api/admin/care/evidence") return json({ evidence: [] });
    if (path === "/api/admin/breeding-report-agents") return json({ agents: [] });
    return json({});
  });
  return seen;
}

test("sidebar navigation swaps static pages without a multi-second hold", async ({ page }) => {
  await mockApp(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
  await expect(page.locator("aside a[href='/billing']")).toBeVisible();

  for (const hop of [
    { href: "/billing", heading: "Billing" },
    { href: "/account", heading: "Profile" },
    { href: "/updates", heading: "Updates" },
    { href: "/tasks", heading: "Team tasks" },
  ] as const) {
    await page.goto("/dashboard");
    const link = page.locator(`aside a.gx-nav-item[href='${hop.href}']`);
    await expect(link).toBeVisible();
    const started = Date.now();
    await link.click();
    await expect(page.getByRole("heading", { name: hop.heading, exact: true })).toBeVisible({ timeout: 2000 });
    expect(Date.now() - started).toBeLessThan(1500);
    await expect(page).toHaveURL(new RegExp(`${hop.href}$`));
  }
});

test("alert settings starts its own reads without waiting for a slow features response", async ({ page }) => {
  const seen = await mockApp(page, { featuresDelayMs: 2500 });
  const opened = Date.now();
  await page.goto("/settings/notifications");
  await expect.poll(() => seen.some((row) => row.path === "/api/alerts/prefs")).toBeTruthy();
  const prefsAt = seen.find((row) => row.path === "/api/alerts/prefs")!.at - opened;
  expect(prefsAt).toBeLessThan(1500);
  await expect(page).toHaveURL(/\/account\/notifications/);
  await expect(page.getByRole("heading", { name: "Notifications", exact: true })).toBeVisible({ timeout: 5000 });
});

test("publish racing clears Loading on a repeat visit", async ({ page }) => {
  await mockApp(page);
  await page.goto("/admin/racing");
  await expect(page.getByRole("heading", { name: "Publish racing" })).toBeVisible();
  await expect(page.getByText("Loading race days…")).toHaveCount(0);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible();
  await page.locator("aside a[href='/admin/racing']").click();
  await expect(page.getByRole("heading", { name: "Publish racing" })).toBeVisible();
  await expect(page.getByText("Loading race days…")).toHaveCount(0, { timeout: 3000 });
});

test("administration clears Loading once the visible lists resolve", async ({ page }) => {
  await mockApp(page);
  await page.goto("/administration");
  await expect(page.getByRole("heading", { name: "Administration" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ownership claims" })).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0, { timeout: 4000 });
  await page.goto("/dashboard");
  await page.locator("aside a[href='/administration']").click();
  await expect(page.getByRole("heading", { name: "Administration" })).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0, { timeout: 4000 });
});
