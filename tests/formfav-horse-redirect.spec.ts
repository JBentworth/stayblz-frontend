import { expect, test, type Page } from "@playwright/test";

const NAME = "Doodah Cartel";
const ID =
  "ff_eyJjb2RlIjoiZ2FsbG9wcyIsIm5hbWUiOiJEb29kYWggQ2FydGVsIiwiYnJlZWQiOiIiLCJ0cmFpbmVyIjoiIiwic2lyZSI6IiIsImRhbSI6IiIsImRhbVNpcmUiOiIiLCJzdGFydHMiOm51bGwsIndpbnMiOm51bGwsInBsYWNlcyI6bnVsbCwibG9nIjpudWxsfQ";
const OLD = `/formfav/horse?name=${encodeURIComponent(NAME)}&code=gallops&promptFollow=1`;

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
  profile: { firstName: "Member", lastName: "User", country: "US", racingRole: "fan", communityRoles: [], organisation: "", city: "", bio: "" },
  preferences: { marketingOptIn: false, updatesSeenAt: "2099-01-01T00:00:00Z", updatesPopup: false },
};

async function mockSignedOut(page: Page) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me") return route.fulfill({ status: 401, json: { error: "Sign in" } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

const followAlert = {
  id: "aaaa0000-0000-4000-8000-0000000000aa",
  chatKind: null,
  chatId: null,
  messageId: null,
  stableId: null,
  actorId: null,
  actorName: "Stayblz",
  group: false,
  emoji: null,
  attachment: null,
  count: 1,
  at: new Date().toISOString(),
  read: false,
  kind: "horse_discovery",
  category: "horses",
  title: "Follow Doodah Cartel?",
  body: "This horse is on a stored race card.",
  link: OLD,
};

async function mockSignedIn(page: Page, alerts: unknown[] = []) {
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/me" || path === "/api/auth/refresh") return route.fulfill({ json: { user: member } });
    if (path === "/api/workspaces") return route.fulfill({ json: { stables: [] } });
    if (path === "/api/updates") return route.fulfill({ json: { updates: [], pinned: [], hasMore: false } });
    if (path === "/api/my-racing/virtual/state") return route.fulfill({ json: { added: false, id: null } });
    if (path === "/api/notifications/settings") {
      return route.fulfill({
        json: {
          settings: { enabled: true, chatMessages: true, chatRequests: true, chatMentions: true, chatReactions: true, paddockCalls: true, previews: true, sound: false, promptedAt: "2099-01-01T00:00:00Z", devices: 0 },
          categories: [],
          push: { available: false, publicKey: null },
        },
      });
    }
    if (path === "/api/notifications/alerts") return route.fulfill({ json: { items: alerts, unread: alerts.length } });
    if (path === "/api/messages/unread") return route.fulfill({ json: { personal: 0, requests: 0, team: 0, alerts: [], alertsUnread: alerts.length, now: new Date().toISOString() } });
    return route.fulfill({ status: 404, json: { error: "missing" } });
  });
}

test("an old /formfav/horse link opens the race-data horse page and keeps promptFollow", async ({ page }) => {
  await mockSignedOut(page);
  await page.goto(`${OLD}&ref=member-1&utm_source=copy`);
  await expect(page).toHaveURL(new RegExp(`/h/${ID}\\?`));
  await expect(page).toHaveURL(/promptFollow=1/);
  await expect(page).toHaveURL(/ref=member-1/);
  await expect(page).toHaveURL(/utm_source=copy/);
  await expect(page.getByRole("heading", { name: NAME })).toBeVisible();
  await expect(page.getByText("This page isn't on the card")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Create a free Stayblz account" })).toBeVisible();
});

test("signed in, the same old link lands on the horse with the follow prompt", async ({ page }) => {
  await mockSignedIn(page);
  await page.goto(OLD);
  await expect(page).toHaveURL(new RegExp(`/h/${ID}\\?promptFollow=1`));
  await expect(page.getByRole("heading", { name: NAME })).toBeVisible();
  await expect(page.getByRole("region", { name: `Want to follow ${NAME}?` })).toBeVisible();
  await expect(page.getByText("This page isn't on the card")).toHaveCount(0);
});

test("tapping Follow Doodah Cartel? opens the horse page with the follow prompt", async ({ page }) => {
  await mockSignedIn(page, [followAlert]);
  await page.goto("/dashboard");
  await page.getByRole("button", { name: /Notifications \(1 new\)/ }).click();
  const panel = page.getByRole("dialog", { name: "Notifications" });
  await expect(panel.getByText("Follow Doodah Cartel?")).toBeVisible();
  await panel.getByRole("button", { name: /Follow Doodah Cartel/ }).click();
  await expect(page).toHaveURL(new RegExp(`/h/${ID}\\?promptFollow=1`));
  await expect(page.getByRole("heading", { name: NAME })).toBeVisible();
  await expect(page.getByRole("region", { name: `Want to follow ${NAME}?` })).toBeVisible();
  await expect(page.getByText("This page isn't on the card")).toHaveCount(0);
});

test("a /formfav/horse link with no name or code does not 404", async ({ page }) => {
  await mockSignedOut(page);
  await page.goto("/formfav/horse?promptFollow=1");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("This page isn't on the card")).toHaveCount(0);

  await mockSignedIn(page);
  await page.goto("/formfav/horse?code=gallops");
  await expect(page).toHaveURL(/\/stayblz-data\?tab=horses/);
  await expect(page.getByText("This page isn't on the card")).toHaveCount(0);
});
