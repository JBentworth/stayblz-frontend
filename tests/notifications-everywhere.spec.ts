import { test, expect, type Page } from "@playwright/test";

// Notifications everywhere (2026-12-03): any server-worded alert kind shows in the bell (even kinds added later), the
// settings page lists the server's categories with three choices (some locked), and /status says whether alerts while
// Stayblz is closed are working. Fictional fixture data, APIs mocked.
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
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};
const STABLE = "22222222-2222-4222-8222-222222222222";
const alert = (extra: Record<string, unknown>) => ({
  id: "aaaa0000-0000-4000-8000-000000000001", chatKind: null, chatId: null, messageId: null, stableId: null,
  actorId: "33333333-3333-4333-8333-333333333333", actorName: "Ben Fixture", group: false, emoji: null, attachment: null, count: 1,
  at: new Date().toISOString(), read: false, ...extra,
});
const categories = [
  { key: "chat", label: "Stayblz Chat", description: "Messages.", level: "all", default: "all", min: "off", ownSwitches: true },
  { key: "security", label: "Account security", description: "A sign-in from a new device.", level: "all", default: "all", min: "all", ownSwitches: false },
  { key: "billing", label: "Billing and payments", description: "Bills and receipts.", level: "all", default: "all", min: "bell", ownSwitches: false },
  { key: "stables", label: "Your stables", description: "Invitations and your team.", level: "all", default: "all", min: "off", ownSwitches: false },
  { key: "community", label: "Community", description: "Likes and comments on your posts.", level: "all", default: "all", min: "off", ownSwitches: false },
  { key: "news", label: "Stayblz news", description: "New posts on the Updates page.", level: "bell", default: "bell", min: "off", ownSwitches: false },
];

async function mock(page: Page, items: unknown[], { pushAlerts = "on", callRelay }: { pushAlerts?: string; callRelay?: string } = {}) {
  const saved: unknown[] = [];
  const queries: string[] = [];
  const state = categories.map((c) => ({ ...c }));
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [{ id: STABLE, name: "Fixture Stable", role: "owner" }] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/status")
      return route.fulfill({ json: { ok: true, server: "up", database: "ok", databaseMs: 30, uptimeSeconds: 9999, notice: null, pushAlerts, callRelay, time: new Date().toISOString() } });
    if (path === "/api/health") return route.fulfill({ json: { ok: true } });
    if (path === "/api/notifications/settings") {
      if (req.method() === "POST") {
        const body = req.postDataJSON();
        saved.push(body);
        for (const [key, level] of Object.entries(body.categories ?? {})) {
          const c = state.find((x) => x.key === key);
          if (c) c.level = level as string;
        }
      }
      return route.fulfill({
        json: {
          settings: { enabled: true, chatMessages: true, chatRequests: true, chatMentions: true, chatReactions: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
          categories: state,
          push: { available: false, publicKey: null },
        },
      });
    }
    if (path === "/api/notifications/alerts") {
      queries.push(url.search);
      return route.fulfill({ json: { items, unread: items.length } });
    }
    if (path === "/api/messages/unread") {
      queries.push(url.search);
      return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: items.length, now: new Date().toISOString() } });
    }
    return route.fulfill({ status: 503, json: { error: "Service unavailable" } });
  });
  return { saved, queries };
}

test("stable, security and even brand-new alert kinds show in the bell with the server's words and open their page", async ({ page }) => {
  const items = [
    alert({ id: "aaaa0000-0000-4000-8000-000000000003", kind: "a_kind_added_next_year", category: "community", title: "Something new", body: "Shown without an app update.", link: "/community" }),
    alert({ id: "aaaa0000-0000-4000-8000-000000000002", kind: "security", category: "security", actorName: "Stayblz", actorId: null, title: "New sign-in", body: "Someone signed in to your account from Safari on iPhone.", link: "/account/security" }),
    alert({ kind: "stable", category: "stables", title: "Fixture Stable", body: "Ben Fixture joined your team.", link: `/workspace?stable=${STABLE}` }),
  ];
  const { queries } = await mock(page, items);
  await page.goto("/my-racing");
  await page.getByRole("button", { name: /Notifications \(3 new\)/ }).click();
  const panel = page.getByRole("dialog", { name: "Notifications" });
  await expect(panel.getByText("Something new")).toBeVisible();
  await expect(panel.getByText("Shown without an app update.")).toBeVisible();
  await expect(panel.getByText("New sign-in")).toBeVisible();
  await expect(panel.getByText("Ben Fixture joined your team.")).toBeVisible();
  // This app asks for every kind (older apps don't, and the server keeps new kinds from them).
  expect(queries.some((q) => q.includes("all=1"))).toBe(true);
  await panel.getByRole("button", { name: /Fixture Stable/ }).click();
  await expect(page).toHaveURL(/\/workspace$/);
});

test("settings list every category with Notify me / Bell only / Off; locked ones can't be lowered; phones fit", async ({ page }) => {
  const { saved } = await mock(page, []);
  await page.goto("/account/notifications");
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Everything else" }) });
  await expect(section).toBeVisible();
  await expect(section.getByText("Stayblz Chat")).toHaveCount(0); // set with its own switches above
  await expect(section.locator(".nt-cat").filter({ hasText: "Account security" }).getByText("Always on")).toBeVisible();
  const billing = section.getByRole("radiogroup", { name: "Billing and payments" });
  await expect(billing.getByRole("radio", { name: "Off" })).toBeDisabled();
  await expect(section.getByRole("radiogroup", { name: "Stayblz news" }).getByRole("radio", { name: "Bell only" })).toBeChecked();
  const community = section.getByRole("radiogroup", { name: "Community" });
  await community.getByRole("radio", { name: "Bell only" }).check();
  await expect(community.getByRole("radio", { name: "Bell only" })).toBeChecked();
  expect(saved).toContainEqual({ categories: { community: "bell" } });
  await expect(page.getByText("Coming later")).toHaveCount(0);

  await page.setViewportSize({ width: 320, height: 760 });
  for (const theme of ["light", "dark"]) {
    await page.addInitScript((t) => localStorage.setItem("stayblz.theme", t), theme);
    await page.goto("/account/notifications");
    await expect(page.getByRole("heading", { name: "Everything else" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `no sideways scroll in ${theme}`).toBeLessThanOrEqual(1);
  }
});

test("/status says when alerts while Stayblz is closed are paused", async ({ page }) => {
  await mock(page, [], { pushAlerts: "off" });
  await page.goto("/status");
  await expect(page.getByText("Alerts while Stayblz is closed")).toBeVisible();
  await expect(page.getByText(/Paused: alerts still show in the bell/)).toBeVisible();
});

test("/status shows whether Paddock calls work on any network (the call relay)", async ({ page }) => {
  await mock(page, [], { callRelay: "off" });
  await page.goto("/status");
  await expect(page.getByText("Paddock calls on any network")).toBeVisible();
  await expect(page.getByText(/Limited: calls between some phone or office networks/)).toBeVisible();
  await mock(page, [], { callRelay: "on" });
  await page.reload();
  const relayRow = page.locator("dl > div", { has: page.getByText("Paddock calls on any network", { exact: true }) });
  await expect(relayRow.locator("dd")).toHaveText("Working");
});
