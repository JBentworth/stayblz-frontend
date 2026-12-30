import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// New member notifications. Fictional fixture data, APIs mocked. Screenshots mark the data as example data.
const shots = "/opt/cursor/artifacts";
const member = {
  id: "11111111-1111-4111-8111-111111111111",
  username: "member@example.test",
  displayName: "Member User",
  role: "member",
  platformRole: "member",
  email: "member@example.test",
  emailVerified: true,
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

const joins = [
  { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1", name: "Ava Example", role: "Trainer", barn: "Example Farm", isFollowing: false, friendStatus: "none", joinedAt: "2026-12-29T12:00:00Z" },
  { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2", name: "Ben Example", role: "Owner", barn: null, isFollowing: true, friendStatus: "outgoing", joinedAt: "2026-12-29T11:00:00Z" },
  { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3", name: "Cara Example", role: null, barn: "Sample Barn", isFollowing: false, friendStatus: "none", joinedAt: "2026-12-28T18:00:00Z" },
];

const listed = (row: (typeof joins)[number], following: boolean, status: string) => ({
  id: row.id,
  name: row.name,
  joinedAt: row.joinedAt,
  connect: { status, canConnect: status === "none" || status === "incoming" },
  follow: { isFollowing: following, followsYou: false, canFollow: !following },
  actions: [
    { type: "connect", method: "POST", path: `/api/messages/people/friends/${row.id}/request` },
    { type: "follow", method: "POST", path: `/api/community/people/${row.id}/follow` },
  ],
});

const singleAlert = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
  kind: "new_member_join",
  chatKind: null,
  chatId: null,
  messageId: null,
  stableId: null,
  actorId: joins[0].id,
  actorName: joins[0].name,
  title: "New member",
  group: false,
  body: "Ava Example just joined Stayblz",
  emoji: null,
  attachment: null,
  count: 1,
  category: "new_member_joins",
  link: `/community/people/${joins[0].id}`,
  at: new Date().toISOString(),
  read: false,
};

const batchAlert = {
  ...singleAlert,
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
  actorId: null,
  actorName: "Stayblz",
  title: "New members",
  body: "3 new members joined Stayblz",
  count: 3,
  link: "/community/new-members",
};

async function mock(page: Page, { flag = true, alerts = [singleAlert, batchAlert], empty = false }: { flag?: boolean; alerts?: unknown[]; empty?: boolean } = {}) {
  const follows = new Set(joins.filter((row) => row.isFollowing).map((row) => row.id));
  const friends = new Map(joins.map((row) => [row.id, row.friendStatus]));
  await page.addInitScript(() => {
    localStorage.setItem("stayblz.theme", "light");
    localStorage.setItem("stayblz.installNudge.shownAt", String(Date.now()));
    localStorage.setItem("stayblz.notify.prompt", String(Date.now()));
  });
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh" || path === "/api/auth/session") return route.fulfill({ json: { user: member } });
    if (path === "/api/features") return route.fulfill({ json: { newMemberNotifications: flag, alertSettings: true } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/notifications/settings") {
      if (req.method() === "POST") {
        return route.fulfill({
          json: {
            settings: { enabled: true, chatMessages: true, chatRequests: true, chatMentions: true, chatReactions: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
            categories: [{ key: "new_member_joins", label: "New members", description: "", level: "all", default: "all", min: "off", ownSwitches: false }],
            push: { available: false, publicKey: null },
          },
        });
      }
      return route.fulfill({
        json: {
          settings: { enabled: true, chatMessages: true, chatRequests: true, chatMentions: true, chatReactions: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
          categories: [{ key: "new_member_joins", label: "New members", description: "When someone joins Stayblz.", level: "all", default: "all", min: "off", ownSwitches: false }],
          push: { available: false, publicKey: null },
        },
      });
    }
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: alerts, unread: alerts.length } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts, alertsUnread: alerts.length } });
    if (path === "/api/community/new-members") {
      return route.fulfill({
        json: {
          members: empty ? [] : joins.map((row) => listed(row, follows.has(row.id), friends.get(row.id) ?? "none")),
        },
      });
    }
    if (path === "/api/community/me") {
      return route.fulfill({ json: { person: { id: member.id, name: member.displayName, headline: "", me: true, horses: 0, starts: 0, wins: 0, earningsCents: 0, followers: 0, followingCount: 0, posts: 0, isFollowing: false, followsYou: false, inventoryOpen: true, lastActive: null, joinedAt: null }, settings: {} } });
    }
    if (path === "/api/community/feed") return route.fulfill({ json: { posts: [], next: null } });
    if (path.startsWith("/api/community/people/") && path.endsWith("/follow") && req.method() === "POST") {
      const id = path.split("/")[4];
      follows.add(id);
      return route.fulfill({ json: { isFollowing: true, followers: 1 } });
    }
    if (path.startsWith("/api/community/people/") && req.method() === "GET" && !path.includes("/horses") && !path.includes("/posts") && !path.includes("/followers") && !path.includes("/following")) {
      const id = path.split("/")[4];
      const row = joins.find((item) => item.id === id);
      if (!row) return route.fulfill({ status: 404, json: { error: "missing" } });
      return route.fulfill({
        json: {
          person: {
            id: row.id, name: row.name, headline: [row.role, row.barn].filter(Boolean).join(" · "), me: false, horses: 0, starts: 0, wins: 0, earningsCents: null,
            followers: follows.has(row.id) ? 1 : 0, followingCount: 0, posts: 0, isFollowing: follows.has(row.id), followsYou: false, inventoryOpen: true, lastActive: null, joinedAt: row.joinedAt,
          },
        },
      });
    }
    if (path === "/api/community/people") {
      return route.fulfill({ json: { people: empty ? [] : joins.map((row) => ({ ...row, headline: [row.role, row.barn].filter(Boolean).join(" · "), me: false, horses: 0, starts: 0, wins: 0, earningsCents: null, followers: 0, followingCount: 0, posts: 0, isFollowing: follows.has(row.id), followsYou: false, inventoryOpen: true, lastActive: null })), page: 1, hasNext: false } });
    }
    if (path === "/api/messages/people/friends") {
      return route.fulfill({
        json: {
          friends: joins.filter((row) => friends.get(row.id) === "friends").map((row) => ({ id: row.id, name: row.name })),
          incoming: [],
          outgoing: joins.filter((row) => friends.get(row.id) === "outgoing").map((row) => ({ id: row.id, name: row.name })),
        },
      });
    }
    if (path.startsWith("/api/messages/people/friends/") && req.method() === "POST") {
      const id = path.split("/")[5];
      friends.set(id, "outgoing");
      return route.fulfill({ json: { status: "outgoing" } });
    }
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/alerts/prefs") return route.fulfill({ json: { prefs: { timezone: "America/Denver", quietStart: 21, quietEnd: 7, dailyPushCap: 5, liveRacing: true } } });
    if (path === "/api/my-racing/preferences") return route.fulfill({ json: { preferences: { entry_alerts: true, workout_alerts: true, result_alerts: true, email_enabled: true } } });
    if (path.startsWith("/api/formfav") || path.startsWith("/api/dashboard") || path.startsWith("/api/overview")) return route.fulfill({ json: {} });
    return route.fulfill({ json: {} });
  });
}

async function markExample(page: Page) {
  await page.evaluate(() => {
    if (document.getElementById("example-data-banner")) return;
    const banner = document.createElement("div");
    banner.id = "example-data-banner";
    banner.textContent = "Example data";
    banner.setAttribute("role", "note");
    Object.assign(banner.style, {
      position: "fixed",
      top: "8px",
      left: "8px",
      zIndex: "200",
      padding: "6px 10px",
      borderRadius: "999px",
      background: "var(--gx-accent, #0d9f74)",
      color: "var(--gx-accent-ink, #fff)",
      font: "700 12px/1.2 sans-serif",
    });
    document.body.appendChild(banner);
  });
}

const shown = { timeout: 15_000 };

test("flag off hides the new member card, settings, and special notification actions", async ({ page }) => {
  await mock(page, { flag: false });
  const features = page.waitForResponse((response) => response.url().includes("/api/features"));
  await page.goto("/dashboard");
  await features;
  await expect(page.getByRole("heading", { name: "Overview." })).toBeVisible(shown);
  await expect(page.getByRole("heading", { name: "New on Stayblz" })).toHaveCount(0);
  await page.goto("/account/notifications");
  await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible(shown);
  await expect(page.getByRole("heading", { name: "New members" })).toHaveCount(0);
  await page.goto("/community");
  await expect(page.getByRole("heading", { name: "Community." })).toBeVisible(shown);
  await expect(page.getByRole("heading", { name: "New on Stayblz" })).toHaveCount(0);
});

test("dashboard card, community card, profile, and settings show new members", async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "New on Stayblz" })).toBeVisible(shown);
  await expect(page.getByRole("link", { name: /Ava Example/ })).toBeVisible(shown);
  await page.getByRole("link", { name: /Ava Example/ }).click();
  await expect(page).toHaveURL(/\/community\/people\/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1/);
  await expect(page.getByRole("button", { name: "Connect" })).toBeVisible(shown);
  await page.goto("/community");
  await expect(page.getByRole("heading", { name: "New on Stayblz" })).toBeVisible(shown);
  await page.goto("/account/notifications");
  await expect(page.getByRole("heading", { name: "New members" })).toBeVisible(shown);
  await expect(page.getByRole("checkbox", { name: /In-app/ })).toBeVisible(shown);
  await expect(page.getByRole("checkbox", { name: /Push Send a notification/ })).toBeVisible(shown);
});

test("notification list and toast offer Connect and Follow, and a batch opens the list", async ({ page }) => {
  await mock(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await page.getByRole("button", { name: /Notifications/ }).click();
  await expect(page.getByText("Ava Example just joined Stayblz")).toBeVisible(shown);
  const ava = page.locator(".nm-notice").filter({ hasText: "Ava Example just joined Stayblz" });
  await ava.getByRole("button", { name: "Connect" }).click();
  await expect(ava.getByRole("button", { name: "Requested" })).toBeVisible();
  await ava.getByRole("button", { name: "Follow" }).click();
  await expect(ava.getByRole("button", { name: "Following" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Requested" }).first()).toBeVisible();
  await page.getByText("3 new members joined").click();
  await expect(page.getByRole("dialog", { name: "New on Stayblz" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "New on Stayblz" }).getByText("Cara Example")).toBeVisible();
});

test("empty new members list says so", async ({ page }) => {
  await mock(page, { empty: true, alerts: [] });
  await page.goto("/community/new-members");
  await expect(page.getByRole("heading", { name: "New on Stayblz" })).toBeVisible(shown);
  await expect(page.getByText("No new members to show yet.")).toBeVisible(shown);
});

for (const width of [390, 768, 1280, 1440] as const) {
  test(`example new member screens at ${width}px`, async ({ page }) => {
    test.setTimeout(60_000);
    mkdirSync(shots, { recursive: true });
    await mock(page);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: "New on Stayblz" })).toBeVisible(shown);
    await markExample(page);
    await page.screenshot({ path: `${shots}/new-members-dashboard-${width}.png`, fullPage: true });
    await page.goto("/community");
    await expect(page.getByRole("heading", { name: "New on Stayblz" })).toBeVisible(shown);
    await markExample(page);
    await page.screenshot({ path: `${shots}/new-members-community-${width}.png`, fullPage: true });
    await page.getByRole("button", { name: /Notifications/ }).click();
    await expect(page.getByText("Ava Example just joined Stayblz")).toBeVisible(shown);
    await markExample(page);
    await page.screenshot({ path: `${shots}/new-members-bell-${width}.png` });
    await page.goto("/community/new-members");
    await expect(page.getByText("Ava Example")).toBeVisible(shown);
    await markExample(page);
    await page.screenshot({ path: `${shots}/new-members-list-${width}.png`, fullPage: true });
    await page.goto("/account/notifications");
    await expect(page.getByRole("heading", { name: "New members" })).toBeVisible(shown);
    await markExample(page);
    await page.screenshot({ path: `${shots}/new-members-settings-${width}.png`, fullPage: true });
  });
}
